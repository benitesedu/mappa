import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, FormEvent, MouseEvent, PointerEvent as ReactPointerEvent, WheelEvent } from 'react'
import { isSupabaseConfigured, supabase, supabaseConfigError } from './lib/supabase'
import { createMapForCurrentUser, createNode as createMapNode, deleteNode as deleteMapNode, loadMapsForCurrentUser, loadSharedMap, updateNode as updateMapNode, updateNodeOrder } from './lib/mappa-data'
import { logAppEvent } from './lib/app-logger'
import {
  ArrowDown, ArrowLeft, Box, CheckCircle2, ChevronDown, ChevronRight, CircleHelp, Database,
  Download, ExternalLink, Home, Layers3, LayoutDashboard, Link2, LogOut, Menu, MoreHorizontal, Plus, Radio,
  Trash2, X,
} from 'lucide-react'

type NodeKind = 'app' | 'menu' | 'feature' | 'api' | 'api_query' | 'api_persistence' | 'database'
type MappaNode = { id: string; parentId: string | null; kind: NodeKind; name: string; description: string; meta?: string; link?: string }
type MappaMap = { id: string; name: string; description?: string; share_token?: string; nodes: MappaNode[] }
type SupabaseHealth = 'checking' | 'connected' | 'unavailable' | 'not-configured' | 'invalid-config'
type AuthMode = 'login' | 'signup' | null
type ContextMenuPosition = { x: number; y: number } | null

const kindConfig: Record<NodeKind, { label: string; color: string; Icon: typeof Box }> = {
  app: { label: 'Aplicação', color: 'violet', Icon: LayoutDashboard },
  menu: { label: 'Menu', color: 'teal', Icon: Menu },
  feature: { label: 'Funcionalidade', color: 'blue', Icon: Layers3 },
  api: { label: 'API', color: 'orange', Icon: Radio },
  api_query: { label: 'API Consulta', color: 'orange', Icon: Radio },
  api_persistence: { label: 'API Persistência', color: 'blue', Icon: Radio },
  database: { label: 'Banco de dados', color: 'green', Icon: Database },
}

function App() {
  const [maps, setMaps] = useState<MappaMap[]>([])
  const [activeMapId, setActiveMapId] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null)
  const [focusPath, setFocusPath] = useState<string[]>([])
  const [isPanelOpen, setPanelOpen] = useState(true)
  const [isAdding, setAdding] = useState(false)
  const [editingNode, setEditingNode] = useState<MappaNode | null>(null)
  const [isInspectorMenuOpen, setInspectorMenuOpen] = useState(false)
  const [isCreatingMap, setCreatingMap] = useState(false)
  const [supabaseHealth, setSupabaseHealth] = useState<SupabaseHealth>('checking')
  const [userName, setUserName] = useState<string | null>(null)
  const [isAccountMenuOpen, setAccountMenuOpen] = useState(false)
  const [authMode, setAuthMode] = useState<AuthMode>(null)
  const [authMessage, setAuthMessage] = useState('')
  const [authSuccess, setAuthSuccess] = useState(false)
  const [isAuthSubmitting, setAuthSubmitting] = useState(false)
  const [contextMenu, setContextMenu] = useState<ContextMenuPosition>(null)
  const [mapMessage, setMapMessage] = useState('')
  const [elementMessage, setElementMessage] = useState('')
  const [shareMessage, setShareMessage] = useState('')
  const [isLoadingMaps, setLoadingMaps] = useState(Boolean(supabase))
  const [sharedMapNotFound, setSharedMapNotFound] = useState(false)
  const [isSavingElement, setSavingElement] = useState(false)
  const [draggedNodeId, setDraggedNodeId] = useState<string | null>(null)
  const [dragOverNodeId, setDragOverNodeId] = useState<string | null>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const focusAnchorRef = useRef<HTMLDivElement>(null)
  const focusNodeRef = useRef<HTMLDivElement>(null)
  const resourceRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const navigationRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [resourceConnections, setResourceConnections] = useState<string[]>([])
  const [childConnections, setChildConnections] = useState<string[]>([])
  const panRef = useRef<{ active: boolean; x: number; y: number; left: number; top: number }>({ active: false, x: 0, y: 0, left: 0, top: 0 })
  const map = maps.find((item) => item.id === activeMapId) ?? maps[0]
  const nodes = map?.nodes ?? []
  const currentFocus = focusPath.length ? focusPath[focusPath.length - 1] : null
  const selected = nodes.find((node) => node.id === selectedId)
  const parentNode = currentFocus ? nodes.find((node) => node.id === currentFocus) : undefined
  const currentFocusNode = currentFocus ? nodes.find((node) => node.id === currentFocus) : undefined
  const inspectedNode = selected ?? parentNode
  const visibleNodes = useMemo(() => nodes.filter((node) => node.parentId === currentFocus), [nodes, currentFocus])
  const navigationNodes = visibleNodes.filter((node) => node.kind !== 'database' && node.kind !== 'api_query')
  const resourceNodes = [
    ...visibleNodes.filter((node) => node.kind === 'database'),
    ...visibleNodes.filter((node) => node.kind === 'api_query'),
  ]
  const focusNodes = focusPath.flatMap((id) => { const node = nodes.find((item) => item.id === id); return node ? [node] : [] })
  const displayedFocusNodes = currentFocusNode?.kind === 'api_query' ? [...focusNodes].reverse() : focusNodes
  const isMapHome = !activeMapId
  const sharedToken = window.location.pathname.match(/^\/map\/([^/]+)$/)?.[1]
  const isSharedMap = Boolean(sharedToken)

  useLayoutEffect(() => {
    function updateResourceConnections() {
      const stage = stageRef.current
      const anchor = focusNodeRef.current
      if (!stage || !anchor || resourceNodes.length === 0) {
        setResourceConnections((connections) => connections.length === 0 ? connections : [])
        return
      }
      const stageRect = stage.getBoundingClientRect()
      const resourcePositions = resourceNodes.flatMap((node) => {
        const element = resourceRefs.current[node.id]
        if (!element) return []
        const rect = element.getBoundingClientRect()
        const connectsToParent = node.id === currentFocus || (node.parentId === currentFocus && currentFocusNode?.kind !== 'api_query')
        const targetElement = node.id === currentFocus
          ? anchor
          : node.parentId === currentFocus
            ? anchor
            : resourceRefs.current[node.parentId ?? '']
        if (!targetElement) return []
        const targetRect = targetElement.getBoundingClientRect()
        return [{
          startX: rect.right - stageRect.left,
          startY: rect.top + rect.height / 2 - stageRect.top,
          targetX: targetRect.left - stageRect.left,
          targetY: targetRect.top + targetRect.height / 2 - stageRect.top,
          connectsToParent,
        }]
      })
      if (resourcePositions.length === 0) {
        setResourceConnections((connections) => connections.length === 0 ? connections : [])
        return
      }
      const busX = Math.max(...resourcePositions.map((position) => position.startX)) + 24
      setResourceConnections(resourcePositions.map(({ startX, startY, targetX, targetY, connectsToParent }) => connectsToParent
        ? `M ${startX} ${startY} H ${busX} V ${targetY} H ${targetX}`
        : `M ${startX} ${startY} H ${busX} V ${targetY} H ${targetX}`))
    }
    setResourceConnections((connections) => connections.length === 0 ? connections : [])
    let frame = 0
    let secondFrame = 0
    frame = window.requestAnimationFrame(() => { secondFrame = window.requestAnimationFrame(updateResourceConnections) })
    window.addEventListener('resize', updateResourceConnections)
    return () => { window.cancelAnimationFrame(frame); window.cancelAnimationFrame(secondFrame); window.removeEventListener('resize', updateResourceConnections) }
  }, [nodes, currentFocus, resourceNodes.length])

  useLayoutEffect(() => {
    setChildConnections((connections) => connections.length === 0 ? connections : [])
    let frame = 0
    let secondFrame = 0
    const measureChildren = () => {
      const stage = stageRef.current
      const anchor = focusNodeRef.current
      const children = navigationNodes.map((node) => navigationRefs.current[node.id]).filter((element): element is HTMLButtonElement => Boolean(element))
      if (!stage || !anchor || children.length === 0) {
        setChildConnections((connections) => connections.length === 0 ? connections : [])
        return
      }
      const stageRect = stage.getBoundingClientRect()
      const anchorRect = anchor.getBoundingClientRect()
      const childRects = children.map((element) => element.getBoundingClientRect())
      const childCenters = childRects.map((rect) => rect.left + rect.width / 2 - stageRect.left)
      const parentX = anchorRect.left + anchorRect.width / 2 - stageRect.left
      const parentY = anchorRect.bottom - stageRect.top
      const firstChildY = Math.min(...childRects.map((rect) => rect.top - stageRect.top))
      const trunkY = Math.max(parentY + 24, firstChildY - 80)
      const left = Math.min(...childCenters)
      const right = Math.max(...childCenters)
      setChildConnections([
        `M ${parentX} ${parentY} V ${trunkY} H ${left}`,
        `M ${left} ${trunkY} H ${right}`,
        ...childRects.map((rect) => { const x = rect.left + rect.width / 2 - stageRect.left; return `M ${x} ${trunkY} V ${rect.top - stageRect.top}` }),
      ])
    }
    frame = window.requestAnimationFrame(() => { secondFrame = window.requestAnimationFrame(measureChildren) })
    return () => { window.cancelAnimationFrame(frame); window.cancelAnimationFrame(secondFrame) }
  }, [nodes, currentFocus, navigationNodes.length])

  useLayoutEffect(() => {
    if (!selectedId) return
    const frame = window.requestAnimationFrame(() => {
      const target = navigationRefs.current[selectedId] ?? resourceRefs.current[selectedId]
      const canvas = stageRef.current?.closest('.canvas')
      if (!target || !(canvas instanceof HTMLDivElement)) return
      const canvasRect = canvas.getBoundingClientRect()
      const targetRect = target.getBoundingClientRect()
      canvas.scrollTo({
        left: canvas.scrollLeft + targetRect.left + targetRect.width / 2 - (canvasRect.left + canvasRect.width / 2),
        top: canvas.scrollTop + targetRect.top + targetRect.height / 2 - (canvasRect.top + canvasRect.height / 2),
        behavior: 'smooth',
      })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [selectedId, focusPath.length])

  useEffect(() => {
    let isActive = true

    async function checkSupabase() {
      if (supabaseConfigError === 'secret-key') {
        if (isActive) setSupabaseHealth('invalid-config')
        return
      }
      if (!isSupabaseConfigured || !supabase) {
        if (isActive) setSupabaseHealth('not-configured')
        return
      }

      const { error } = await supabase.rpc('mappa_health_check')
      if (isActive) setSupabaseHealth(error ? 'unavailable' : 'connected')
    }

    void checkSupabase()
    const interval = window.setInterval(() => void checkSupabase(), 30000)
    return () => {
      isActive = false
      window.clearInterval(interval)
    }
  }, [])

  useEffect(() => {
    if (!supabase) {
      if (isSharedMap) setSharedMapNotFound(true)
      setLoadingMaps(false)
      return
    }
    let isActive = true
    supabase.auth.getUser().then(({ data }) => {
      if (isActive) setUserName(data.user?.user_metadata?.full_name || data.user?.email?.split('@')[0] || null)
    })
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (isActive) setUserName(session?.user.user_metadata?.full_name || session?.user.email?.split('@')[0] || null)
    })
    return () => {
      isActive = false
      authListener.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!supabase) return
    let isActive = true
    async function loadUserMaps() {
      setLoadingMaps(true)
      try {
        const storedMaps = await loadMapsForCurrentUser()
        if (isActive && storedMaps) setMaps(storedMaps)
      } catch (error) {
        if (isActive) setMapMessage(error instanceof Error ? error.message : 'Não foi possível carregar os mapas.')
      } finally {
        if (isActive) setLoadingMaps(false)
      }
    }

    if (sharedToken) {
      void loadSharedMap(sharedToken).then((sharedMap) => {
        if (!isActive) return
        if (!sharedMap) {
          setSharedMapNotFound(true)
          return
        }
        setMaps([sharedMap])
        setActiveMapId(sharedMap.id)
      }).catch((error) => {
        if (isActive) {
          setMapMessage(error instanceof Error ? error.message : 'Não foi possível abrir o mapa compartilhado.')
          setSharedMapNotFound(true)
        }
      }).finally(() => {
        if (isActive) setLoadingMaps(false)
      })
      return () => { isActive = false }
    }

    void loadUserMaps()
    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN') void loadUserMaps()
      if (event === 'SIGNED_OUT' && isActive) {
        setMaps([])
        setActiveMapId('')
      }
    })
    return () => {
      isActive = false
      authListener.subscription.unsubscribe()
    }
  }, [])

  function childrenOf(id: string) { return nodes.filter((node) => node.parentId === id) }
  function navigationChildrenOf(id: string) { return nodes.find((node) => node.id === id)?.kind === 'database' ? [] : childrenOf(id) }
  function hasFlowChildren(id: string) { return childrenOf(id).some((node) => node.kind !== 'database' && node.kind !== 'api_query') }

  function updateNodes(update: MappaNode[] | ((current: MappaNode[]) => MappaNode[])) {
    setMaps((current) => current.map((item) => item.id === activeMapId ? { ...item, nodes: typeof update === 'function' ? update(item.nodes) : update } : item))
  }

  async function createMap(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') || '').trim()
    const description = String(form.get('description') || '').trim()
    if (!name || !description) return

    if (supabase) {
      const { data: userData } = await supabase.auth.getUser()
      if (!userData.user) {
        setCreatingMap(false)
        setAuthMessage('Acesse sua conta para criar um mapa.')
        setAuthSuccess(false)
        setAuthMode('login')
        logAppEvent({ screen: 'Tela inicial', button: 'Criar mapa', action: 'Solicitar autenticação para criar mapa', success: false })
        return
      }
      try {
        const createdMap = await createMapForCurrentUser(name, description)
        setMaps((current) => [...current, createdMap])
        setActiveMapId(createdMap.id)
        setFocusPath([])
        setSelectedId('')
        setCreatingMap(false)
        logAppEvent({ screen: 'Tela inicial', button: 'Criar mapa', action: 'Criar mapa', success: true, metadata: { mapId: createdMap.id } })
      } catch (error) {
        const technicalError = error instanceof Error ? error.message : 'Não foi possível criar o mapa.'
        setMapMessage(technicalError)
        logAppEvent({ screen: 'Tela inicial', button: 'Criar mapa', action: 'Criar mapa', technicalError, success: false, metadata: { name } })
      }
      return
    }

    const id = `map-${Date.now()}`
    const share_token = typeof crypto.randomUUID === 'function' ? crypto.randomUUID().replace(/-/g, '') : `${Date.now()}-${Math.random().toString(36).slice(2)}`
    setMaps((current) => [...current, { id, name, description, share_token, nodes: [] }])
    setActiveMapId(id)
    setFocusPath([])
    setSelectedId('')
    setCreatingMap(false)
  }

  async function copyShareLink() {
    if (!map?.share_token) return
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/map/${map.share_token}`)
      setShareMessage('Link copiado')
      logAppEvent({ screen: 'Mapa', button: 'Compartilhar', action: 'Copiar link compartilhável', success: true, metadata: { mapId: map.id } })
    } catch {
      setShareMessage('Não foi possível copiar o link')
      logAppEvent({ screen: 'Mapa', button: 'Compartilhar', action: 'Copiar link compartilhável', technicalError: 'Clipboard indisponível', success: false, metadata: { mapId: map.id } })
    }
    window.setTimeout(() => setShareMessage(''), 2200)
  }

  function openMapCreation() {
    setMapMessage('')
    setCreatingMap(true)
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) {
      setAuthMessage('A autenticação do Supabase não está configurada.')
      return
    }
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') || '').trim()
    const password = String(form.get('password') || '')
    setAuthSubmitting(true)
    setAuthMessage('')
    setAuthSuccess(false)
    const result = authMode === 'signup'
      ? await supabase.auth.signUp({ email, password, options: { data: { first_name: String(form.get('first_name') || '').trim(), last_name: String(form.get('last_name') || '').trim() } } })
      : await supabase.auth.signInWithPassword({ email, password })
    setAuthSubmitting(false)
    if (result.error) {
      setAuthMessage(result.error.message)
      logAppEvent({ screen: 'Conta', button: authMode === 'signup' ? 'Criar cadastro' : 'Entrar', action: authMode === 'signup' ? 'Criar usuário' : 'Acessar conta', technicalError: result.error.message, success: false })
      return
    }
    if (authMode === 'signup' && !result.data.session) {
      setAuthSuccess(true)
      logAppEvent({ screen: 'Conta', button: 'Criar cadastro', action: 'Criar usuário', success: true, metadata: { confirmationRequired: true } })
      return
    }
    logAppEvent({ screen: 'Conta', button: 'Entrar', action: 'Acessar conta', success: true })
    setAuthMode(null)
  }

  function handleCanvasContextMenu(event: MouseEvent<HTMLDivElement>) {
    event.preventDefault()
    setContextMenu({ x: event.clientX, y: event.clientY })
  }

  function addElementFromCanvas() {
    setSelectedId('')
    setAdding(true)
    setContextMenu(null)
  }

  function reorderNodes(targetId: string) {
    if (!draggedNodeId || draggedNodeId === targetId) return
    const siblings = nodes.filter((node) => node.parentId === currentFocus)
    const fromIndex = siblings.findIndex((node) => node.id === draggedNodeId)
    const targetIndex = siblings.findIndex((node) => node.id === targetId)
    if (fromIndex < 0 || targetIndex < 0) return
    const ordered = [...siblings]
    const [moved] = ordered.splice(fromIndex, 1)
    ordered.splice(targetIndex, 0, moved)
    let siblingIndex = 0
    updateNodes((current) => current.map((node) => node.parentId === currentFocus ? ordered[siblingIndex++] : node))
    setDraggedNodeId(null)
    setDragOverNodeId(null)
    if (supabase && activeMapId) {
      void updateNodeOrder(activeMapId, ordered.map((node) => node.id)).then(() => {
        logAppEvent({ screen: 'Mapa', button: 'Elemento', action: 'Reorganizar elementos', success: true, metadata: { mapId: activeMapId, parentId: currentFocus, nodeIds: ordered.map((node) => node.id) } })
      }).catch((error) => {
        const technicalError = error instanceof Error ? error.message : 'Não foi possível salvar a ordem dos elementos.'
        logAppEvent({ screen: 'Mapa', button: 'Elemento', action: 'Reorganizar elementos', technicalError, success: false, metadata: { mapId: activeMapId } })
      })
    }
  }

  function deleteNode(id: string) {
    const idsToDelete = new Set<string>()
    const collectDescendants = (parentId: string) => {
      idsToDelete.add(parentId)
      nodes.filter((node) => node.parentId === parentId).forEach((node) => collectDescendants(node.id))
    }
    collectDescendants(id)
    updateNodes((current) => current.filter((node) => !idsToDelete.has(node.id)))
    setFocusPath((path) => path.filter((focusId) => !idsToDelete.has(focusId)))
    setSelectedId('')
    if (supabase) {
      void deleteMapNode(id).then(() => {
        logAppEvent({ screen: 'Mapa', button: 'Excluir item', action: 'Excluir elemento', success: true, metadata: { nodeId: id } })
      }).catch((error) => {
        const technicalError = error instanceof Error ? error.message : 'Não foi possível excluir o elemento.'
        setElementMessage(technicalError)
        logAppEvent({ screen: 'Mapa', button: 'Excluir item', action: 'Excluir elemento', technicalError, success: false, metadata: { nodeId: id } })
      })
    }
  }

  function focusInto(id: string) {
    if (nodes.find((node) => node.id === id)?.kind === 'database' || childrenOf(id).length === 0) return
    setFocusPath((path) => path.includes(id) ? path : [...path, id])
    setSelectedId('')
  }

  function selectTreeNode(id: string) {
    const path: string[] = []
    let parentId = nodes.find((node) => node.id === id)?.parentId ?? null
    while (parentId) {
      path.unshift(parentId)
      parentId = nodes.find((node) => node.id === parentId)?.parentId ?? null
    }
    setFocusPath(path)
    setSelectedId(id)
  }

  function goBack() {
    setFocusPath((path) => path.slice(0, -1))
    setSelectedId('')
  }

  function handleWheel(event: WheelEvent<HTMLDivElement>) {
    if (Math.abs(event.deltaY) < 16) return
    if (event.deltaY < 0) {
      if (hoveredNodeId) focusInto(hoveredNodeId)
    } else if (focusPath.length) goBack()
  }

  function handleCanvasPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('button, .context-menu')) return
    const canvas = event.currentTarget
    panRef.current = { active: true, x: event.clientX, y: event.clientY, left: canvas.scrollLeft, top: canvas.scrollTop }
    canvas.setPointerCapture(event.pointerId)
  }

  function handleCanvasPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!panRef.current.active) return
    const canvas = event.currentTarget
    canvas.scrollLeft = panRef.current.left - (event.clientX - panRef.current.x)
    canvas.scrollTop = panRef.current.top - (event.clientY - panRef.current.y)
  }

  function stopCanvasPan(event: ReactPointerEvent<HTMLDivElement>) {
    if (panRef.current.active && event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    panRef.current.active = false
  }

  async function addNode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') || '').trim()
    if (!name) return
    const kind = String(form.get('kind')) as NodeKind
    const description = String(form.get('description') || '').trim() || 'Novo item do mapa'
    const meta = String(form.get('meta') || '').trim() || undefined
    const link = String(form.get('link') || '').trim() || undefined
    const parentId = selectedId || currentFocus || null
    let newNode: MappaNode = { id: `${kind}-${Date.now()}`, parentId, kind, name, description, meta, link }

    if (supabase) {
      setSavingElement(true)
      const { data: userData } = await supabase.auth.getUser()
      if (!userData.user) {
        setSavingElement(false)
        setAdding(false)
        setAuthMessage('Acesse sua conta para adicionar um elemento.')
        setAuthSuccess(false)
        setAuthMode('login')
        return
      }
      try {
        const storedNode = await createMapNode({ mapId: activeMapId, parentId, kind, name, description, meta, link })
        newNode = { id: storedNode.id, parentId: storedNode.parent_id, kind: storedNode.kind, name: storedNode.name, description: storedNode.description, meta: storedNode.meta ?? undefined, link: storedNode.link ?? undefined }
      } catch (error) {
        setSavingElement(false)
        const technicalError = error instanceof Error ? error.message : 'Não foi possível adicionar o elemento.'
        setElementMessage(technicalError)
        logAppEvent({ screen: 'Mapa', button: 'Criar elemento', action: 'Criar elemento', technicalError, success: false, metadata: { kind, mapId: activeMapId } })
        return
      }
      setSavingElement(false)
    }

    updateNodes((current) => [...current, newNode])
    if (parentId) {
      setFocusPath((path) => {
        const parentIndex = path.indexOf(parentId)
        return parentIndex >= 0 ? path.slice(0, parentIndex + 1) : [...path, parentId]
      })
    }
    setAdding(false)
    logAppEvent({ screen: 'Mapa', button: 'Criar elemento', action: 'Criar elemento', success: true, metadata: { kind, nodeId: newNode.id, parentId: selectedId || null } })
  }

  async function editNode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editingNode) return
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') || '').trim()
    if (!name) return
    const kind = String(form.get('kind')) as NodeKind
    const description = String(form.get('description') || '').trim() || 'Novo item do mapa'
    const meta = String(form.get('meta') || '').trim() || undefined
    const link = String(form.get('link') || '').trim() || undefined
    let updatedNode: MappaNode = { ...editingNode, kind, name, description, meta, link }

    if (supabase) {
      setSavingElement(true)
      try {
        const storedNode = await updateMapNode(editingNode.id, { kind, name, description, meta, link })
        updatedNode = { id: storedNode.id, parentId: storedNode.parent_id, kind: storedNode.kind, name: storedNode.name, description: storedNode.description, meta: storedNode.meta ?? undefined, link: storedNode.link ?? undefined }
      } catch (error) {
        setElementMessage(error instanceof Error ? error.message : 'Não foi possível atualizar o elemento.')
        setSavingElement(false)
        return
      }
      setSavingElement(false)
    }

    updateNodes((current) => current.map((node) => node.id === updatedNode.id ? updatedNode : node))
    setEditingNode(null)
    logAppEvent({ screen: 'Mapa', button: 'Editar elemento', action: 'Editar elemento', success: true, metadata: { nodeId: updatedNode.id } })
  }

  function exportMap() {
    const blob = new Blob([JSON.stringify({ version: 2, activeMapId, maps }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url; anchor.download = 'mappa-mapa.json'; anchor.click(); URL.revokeObjectURL(url)
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <button className="brand" title="Ver todos os mapas" onClick={() => { setActiveMapId(''); setFocusPath([]); setSelectedId('') }}><div className="brand-mark"><img src="/mappa-mark.svg" alt="" /></div><span>mappa</span><small>ARQUITETURA DE APLICAÇÕES</small></button>{!isMapHome && <div className="map-selector"><span>MAPA ATIVO</span><select value={activeMapId} onChange={(event) => { setActiveMapId(event.target.value); setFocusPath([]); setSelectedId('') }}>{maps.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><button className="tiny-add" title="Criar novo mapa" onClick={openMapCreation}><Plus size={15} /></button></div>}
        <div className="top-actions">{!isMapHome && <><button className="ghost-button share-button" onClick={copyShareLink}><Link2 size={15} /> Compartilhar</button><button className="primary-button" onClick={exportMap}><Download size={16} /> Exportar mapa</button></>}<AccountArea userName={userName} open={isAccountMenuOpen} onToggle={() => setAccountMenuOpen((open) => !open)} onClose={() => setAccountMenuOpen(false)} onLogin={() => { setAuthMessage(''); setAuthSuccess(false); setAuthMode('login') }} onSignup={() => { setAuthMessage(''); setAuthSuccess(false); setAuthMode('signup') }} /></div>
      </header>
       {isLoadingMaps ? <LoadingScreen /> : sharedMapNotFound ? <SharedMapNotFound /> : isMapHome ? <MapHome maps={maps} status={supabaseHealth} onCreate={openMapCreation} onOpen={(id) => { setActiveMapId(id); setFocusPath([]); setSelectedId('') }} /> : <section className="workspace">
        <aside className={`sidebar ${isPanelOpen ? '' : 'closed'}`}>
          <div className="side-heading"><div><span className="eyebrow">VISÃO GERAL</span><h1>{map?.name ?? 'Mapa vazio'}</h1></div><button className="icon-button" onClick={() => setPanelOpen(false)}><ArrowLeft size={17} /></button></div>
           <p className="side-description">{map?.description || 'Descrição não informada.'}</p>
           <div className="side-section"><div className="section-label">NAVEGAÇÃO <span>⌘ K</span></div><div className="nav-item active"><LayoutDashboard size={16} /> Mapa atual <span className="live-dot" /></div></div>
            <div className="side-section tree-section"><div className="section-label architecture-label">ARQUITETURA <button className="tiny-add" onClick={() => { setSelectedId(''); setAdding(true) }}><Plus size={14} /></button></div>{nodes.filter((node) => !node.parentId).map((node) => <TreeItem key={node.id} node={node} nodes={nodes} selectedId={selectedId} onSelect={selectTreeNode} />)}</div>
        </aside>
        {!isPanelOpen && <button className="reopen-panel" onClick={() => setPanelOpen(true)}><ArrowDown size={16} /></button>}
        <div className="canvas-area" onWheel={handleWheel}>
            <div className="canvas-toolbar"><div className="breadcrumb"><button onClick={() => { setFocusPath([]); setSelectedId('') }}>Mapa</button>{focusPath.map((id) => <span key={id}><ChevronRight size={13} /><button onClick={() => { const index = focusPath.indexOf(id); setFocusPath(focusPath.slice(0, index + 1)); setSelectedId(id) }}>{nodes.find((node) => node.id === id)?.name}</button></span>)}</div><div className="canvas-actions"><span className="hint"><ArrowDown size={14} /> Arraste para organizar · role para navegar</span><button className="icon-button light"><CircleHelp size={17} /></button></div></div>
              <div className="canvas" aria-label="Mapa hierárquico de aplicações" onContextMenu={handleCanvasContextMenu} onClick={() => { setContextMenu(null); setSelectedId('') }} onPointerDown={handleCanvasPointerDown} onPointerMove={handleCanvasPointerMove} onPointerUp={stopCanvasPan} onPointerCancel={stopCanvasPan}>
            <div className="grid-pattern" />
             <div className="canvas-title"><span className="eyebrow">NÍVEL {focusPath.length + 1} · {currentFocus ? kindConfig[nodes.find((node) => node.id === currentFocus)!.kind].label.toUpperCase() : 'PORTFÓLIO'}</span><h2>{currentFocus ? nodes.find((node) => node.id === currentFocus)?.name : 'Todas as aplicações'}</h2><p>{currentFocus ? 'Selecione um item para continuar.' : 'Visualização das relações entre os seus produtos.'}</p></div>
              <div ref={stageRef} className={`node-stage level-${focusPath.length} ${currentFocusNode?.kind === 'api_query' ? 'api-focus' : ''} ${childConnections.length > 0 ? 'has-child-connections' : ''} ${currentFocus && hasFlowChildren(currentFocus) ? 'has-navigable-children' : ''}`}>
                {displayedFocusNodes.length > 0 && <div ref={focusAnchorRef} className={`focus-anchor ${currentFocusNode?.kind === 'api_query' ? 'focus-anchor-horizontal' : ''}`}>{displayedFocusNodes.map((focusNode) => <Fragment key={focusNode.id}><FocusNode node={focusNode} nodeRef={focusNode.id === currentFocus ? (element) => { focusNodeRef.current = element } : undefined} label={focusNode.id === currentFocus ? 'ITEM PAI' : 'ITEM ANTERIOR'} /><div className="connector-line" /></Fragment>)}</div>}
                {resourceConnections.length > 0 && <svg className="resource-connections" aria-hidden="true"><g>{resourceConnections.map((path, index) => <path key={index} d={path} />)}</g></svg>}
                {childConnections.length > 0 && <svg className="child-connections" aria-hidden="true"><g>{childConnections.map((path, index) => <path key={index} d={path} />)}</g></svg>}
                 <div className={`node-layout ${resourceNodes.length > 0 ? 'has-resources' : ''}`}>{resourceNodes.length > 0 && <div className="resource-rail">{resourceNodes.map((node, index) => <MapNode key={node.id} node={node} hasChildren={childrenOf(node.id).length > 0} nodeRef={(element) => { resourceRefs.current[node.id] = element }} selected={node.id === selectedId} dragOver={node.id === dragOverNodeId} index={index} onClick={() => setSelectedId(node.id)} onOpen={() => focusInto(node.id)} onHover={() => setHoveredNodeId(node.id)} onLeave={() => setHoveredNodeId(null)} onDragStart={() => setDraggedNodeId(node.id)} onDragOver={() => setDragOverNodeId(node.id)} onDrop={() => reorderNodes(node.id)} onDragEnd={() => { setDraggedNodeId(null); setDragOverNodeId(null) }} />)}</div>}<div className="node-grid">{navigationNodes.map((node, index) => <MapNode key={node.id} node={node} nodeRef={(element) => { navigationRefs.current[node.id] = element }} hasChildren={childrenOf(node.id).length > 0} selected={node.id === selectedId} dragOver={node.id === dragOverNodeId} index={index} onClick={() => setSelectedId(node.id)} onOpen={() => focusInto(node.id)} onHover={() => setHoveredNodeId(node.id)} onLeave={() => setHoveredNodeId(null)} onDragStart={() => setDraggedNodeId(node.id)} onDragOver={() => setDragOverNodeId(node.id)} onDrop={() => reorderNodes(node.id)} onDragEnd={() => { setDraggedNodeId(null); setDragOverNodeId(null) }} />)}{navigationNodes.length === 0 && resourceNodes.length === 0 && (currentFocus ? <StopNode /> : nodes.length === 0 ? <div className="empty-architecture"><div className="empty-architecture-mark"><Plus size={18} /></div><h3>Crie aqui sua arquitetura</h3><p>Adicione o primeiro elemento para começar a organizar este mapa.</p><button className="primary-button" onClick={(event) => { event.stopPropagation(); addElementFromCanvas() }}><Plus size={16} /> Adicionar elemento</button></div> : <div className="empty-map">Não há itens relacionados neste nível.</div>)}</div></div>
            </div>
             <div className="scroll-guide"><span>Role para navegar</span><ArrowDown size={15} /></div>
           </div>
           {contextMenu && <div className="context-menu" style={{ left: contextMenu.x, top: contextMenu.y }} onClick={(event) => event.stopPropagation()}><button type="button" onClick={addElementFromCanvas}><Plus size={15} /> Adicionar elemento</button></div>}
           <footer className="canvas-footer"><SupabaseStatus status={supabaseHealth} /><span>{shareMessage || <>Atualizado agora · <strong>v1.0</strong></>}</span></footer>
        </div>
           <aside className="inspector"><div className="inspector-head"><span className="eyebrow">{selected ? 'DETALHES DO ITEM' : parentNode ? 'ITEM PAI' : 'DETALHES DO ITEM'}</span>{inspectedNode && <div className="inspector-menu-wrap"><button className="icon-button" onClick={() => setInspectorMenuOpen((open) => !open)}><MoreHorizontal size={17} /></button>{isInspectorMenuOpen && <div className="inspector-menu"><button onClick={() => { setEditingNode(inspectedNode); setInspectorMenuOpen(false); setElementMessage('') }}>Editar item</button></div>}</div>}</div>{selected ? <InspectorContent node={selected} parentNode={selected.parentId ? nodes.find((node) => node.id === selected.parentId) : undefined} childCount={childrenOf(selected.id).length} canOpen={navigationChildrenOf(selected.id).length > 0} onAdd={() => setAdding(true)} onOpen={() => focusInto(selected.id)} onDelete={() => deleteNode(selected.id)} /> : parentNode ? <InspectorContent node={parentNode} childCount={childrenOf(parentNode.id).length} canOpen={navigationChildrenOf(parentNode.id).length > 0} onAdd={() => setAdding(true)} onOpen={() => focusInto(parentNode.id)} onDelete={() => deleteNode(parentNode.id)} /> : <p>Selecione um item no mapa.</p>}</aside>
      </section>}
      {isCreatingMap && <div className="modal-backdrop" onMouseDown={() => setCreatingMap(false)}><form className="modal map-create-modal" onSubmit={createMap} onMouseDown={(event) => event.stopPropagation()}><div className="modal-header"><div><span className="eyebrow">NOVO MAPA</span><h2>Criar mapa</h2></div><button type="button" className="icon-button" onClick={() => setCreatingMap(false)}><X size={18} /></button></div><p className="modal-intro">Informe os dados principais para identificar o mapa e seu objetivo.</p><label>Nome do mapa<input name="name" autoFocus required maxLength={120} placeholder="Ex.: Arquitetura do atendimento" /></label><label>Descrição<textarea name="description" required maxLength={500} rows={4} placeholder="Descreva o escopo e a finalidade deste mapa" /></label><div className="field-hint">Use uma descrição objetiva. Ela será exibida na lista de mapas.</div>{mapMessage && <p className="auth-message">{mapMessage}</p>}<div className="modal-actions"><button type="button" className="ghost-button" onClick={() => setCreatingMap(false)}>Cancelar</button><button className="primary-button" type="submit"><Plus size={16} /> Criar mapa</button></div></form></div>}
       {isAdding && <div className="modal-backdrop" onMouseDown={() => !isSavingElement && setAdding(false)}><form className="modal" onSubmit={addNode} onMouseDown={(event) => event.stopPropagation()}><div className="modal-header"><div><span className="eyebrow">NOVO ITEM</span><h2>Adicionar ao mapa</h2></div><button type="button" className="icon-button" disabled={isSavingElement} onClick={() => setAdding(false)}><X size={18} /></button></div><label>Tipo<select name="kind" defaultValue={selected ? (selected.kind === 'app' || selected.kind === 'menu' ? 'feature' : 'api_persistence') : 'app'} disabled={isSavingElement}><option value="app">Aplicação</option><option value="menu">Menu</option><option value="feature">Funcionalidade</option><option value="api_query">API Consulta</option><option value="api_persistence">API Persistência</option><option value="api">API</option><option value="database">Banco de dados</option></select></label><label>Nome<input name="name" autoFocus placeholder="Ex.: Catálogo de produtos" disabled={isSavingElement} /></label><label>Descrição<input name="description" placeholder="Descreva a finalidade deste item" disabled={isSavingElement} /></label><label>Contexto<input name="meta" placeholder="Ex.: REST · :8080" disabled={isSavingElement} /></label><label>Link da aplicação <span className="optional">opcional</span><input name="link" type="url" placeholder="https://sua-aplicacao.com.br" disabled={isSavingElement} /></label>{elementMessage && <p className="auth-message">{elementMessage}</p>}<div className="modal-actions"><button type="button" className="ghost-button" disabled={isSavingElement} onClick={() => setAdding(false)}>Cancelar</button><button className="primary-button" type="submit" disabled={isSavingElement}>{isSavingElement ? 'Salvando...' : <><Plus size={16} /> Criar item</>}</button></div></form></div>}
       {editingNode && <div className="modal-backdrop" onMouseDown={() => !isSavingElement && setEditingNode(null)}><form className="modal" onSubmit={editNode} onMouseDown={(event) => event.stopPropagation()}><div className="modal-header"><div><span className="eyebrow">EDITAR ITEM</span><h2>Editar item</h2></div><button type="button" className="icon-button" disabled={isSavingElement} onClick={() => setEditingNode(null)}><X size={18} /></button></div><label>Tipo<select name="kind" defaultValue={editingNode.kind} disabled={isSavingElement}><option value="app">Aplicação</option><option value="menu">Menu</option><option value="feature">Funcionalidade</option><option value="api_query">API Consulta</option><option value="api_persistence">API Persistência</option><option value="api">API</option><option value="database">Banco de dados</option></select></label><label>Nome<input name="name" autoFocus defaultValue={editingNode.name} disabled={isSavingElement} /></label><label>Descrição<input name="description" defaultValue={editingNode.description} disabled={isSavingElement} /></label><label>Contexto<input name="meta" defaultValue={editingNode.meta ?? ''} placeholder="Ex.: REST · :8080" disabled={isSavingElement} /></label><label>Link da aplicação <span className="optional">opcional</span><input name="link" type="url" defaultValue={editingNode.link ?? ''} placeholder="https://sua-aplicacao.com.br" disabled={isSavingElement} /></label>{elementMessage && <p className="auth-message">{elementMessage}</p>}<div className="modal-actions"><button type="button" className="ghost-button" disabled={isSavingElement} onClick={() => setEditingNode(null)}>Cancelar</button><button className="primary-button" type="submit" disabled={isSavingElement}>{isSavingElement ? 'Salvando...' : 'Salvar alterações'}</button></div></form></div>}
      {authMode && <div className="modal-backdrop" onMouseDown={() => setAuthMode(null)}><form className="modal auth-modal" onSubmit={submitAuth} onMouseDown={(event) => event.stopPropagation()}>{authSuccess ? <div className="auth-success"><button type="button" className="icon-button auth-close" onClick={() => setAuthMode(null)}><X size={18} /></button><div className="success-icon"><CheckCircle2 size={28} /></div><span className="eyebrow">CADASTRO CONCLUÍDO</span><h2>Cadastro realizado</h2><p>Enviamos uma mensagem para o seu e-mail. Confirme a conta para poder acessar o Mappa.</p><button type="button" className="success-login-link" onClick={() => { setAuthSuccess(false); setAuthMessage(''); setAuthMode('login') }}>Acessar sua conta</button></div> : <><div className="modal-header"><div><span className="eyebrow">CONTA MAPPA</span><h2>{authMode === 'signup' ? 'Criar novo cadastro' : 'Acesse sua conta'}</h2></div><button type="button" className="icon-button" onClick={() => setAuthMode(null)}><X size={18} /></button></div><p className="modal-intro">{authMode === 'signup' ? 'Informe seus dados para criar uma conta.' : 'Informe seu e-mail e sua senha para continuar.'}</p>{authMode === 'signup' && <div className="form-row"><label>Nome<input name="first_name" required maxLength={80} autoFocus placeholder="Ex.: Eduardo" /></label><label>Sobrenome<input name="last_name" required maxLength={120} placeholder="Ex.: Martins" /></label></div>}<label>E-mail<input name="email" required type="email" autoFocus={authMode === 'login'} placeholder="voce@empresa.com" /></label><label>Senha<input name="password" required minLength={8} type="password" placeholder="Mínimo de 8 caracteres" /></label>{authMessage && <p className="auth-message">{authMessage}</p>}<div className="modal-actions"><button type="button" className="ghost-button" onClick={() => setAuthMode(null)}>Cancelar</button><button className="primary-button" type="submit" disabled={isAuthSubmitting}>{isAuthSubmitting ? 'Aguarde...' : authMode === 'signup' ? 'Criar cadastro' : 'Entrar'}</button></div></>}</form></div>}
    </main>
  )
}

function InspectorContent({ node, parentNode, childCount, canOpen, onAdd, onOpen, onDelete }: { node: MappaNode; parentNode?: MappaNode; childCount: number; canOpen: boolean; onAdd: () => void; onOpen: () => void; onDelete: () => void }) {
  const config = kindConfig[node.kind]
  const Icon = config.Icon
  return <><div className={`large-icon ${config.color}`}><Icon size={23} /></div><div className="inspector-title"><h3>{node.name}</h3><span className={`type-pill ${config.color}`}>{config.label}</span></div><p className="inspector-description">{node.description}</p><div className="detail-list">{parentNode && <div><span>Item pai</span><strong>{parentNode.name}</strong></div>}<div><span>Contexto</span><strong>{node.meta && node.meta !== 'Não informado' ? node.meta : ''}</strong></div><div><span>Itens relacionados</span><strong>{childCount} itens <Link2 size={13} /></strong></div><div><span>Identificador</span><strong className="mono">{node.id}</strong></div></div><button className="add-child" onClick={onAdd}><Plus size={16} /> Adicionar item relacionado</button>{canOpen && <button className="open-level" onClick={onOpen}>Ver itens relacionados <ChevronRight size={15} /></button>}<button className="delete-node" onClick={() => { if (window.confirm(`Excluir "${node.name}" e todos os itens relacionados?`)) onDelete() }}><Trash2 size={15} /> Excluir item</button></>
}

function TreeItem({ node, nodes, selectedId, onSelect, depth = 0 }: { node: MappaNode; nodes: MappaNode[]; selectedId: string; onSelect: (id: string) => void; depth?: number }) {
  const config = kindConfig[node.kind]
  const Icon = config.Icon
  const children = nodes.filter((child) => child.parentId === node.id)
  return <div><button className={`tree-item ${selectedId === node.id ? 'selected' : ''}`} style={{ '--tree-depth': Math.min(depth, 3) } as CSSProperties} onClick={() => onSelect(node.id)}><Icon size={15} /><span>{node.name}</span>{children.length > 0 && <small>{children.length}</small>}</button>{children.length > 0 && <div className="tree-children">{children.map((child) => <TreeItem key={child.id} node={child} nodes={nodes} selectedId={selectedId} onSelect={onSelect} depth={depth + 1} />)}</div>}</div>
}

function MapNode({ node, hasChildren, nodeRef, selected, dragOver, index, onClick, onOpen, onHover, onLeave, onDragStart, onDragOver, onDrop, onDragEnd }: { node: MappaNode; hasChildren: boolean; nodeRef?: (element: HTMLButtonElement | null) => void; selected: boolean; dragOver: boolean; index: number; onClick: () => void; onOpen: () => void; onHover: () => void; onLeave: () => void; onDragStart: () => void; onDragOver: () => void; onDrop: () => void; onDragEnd: () => void }) {
  const config = kindConfig[node.kind]
  const Icon = config.Icon
  return <button ref={nodeRef} className={`map-node ${selected ? 'selected' : ''} ${dragOver ? 'drag-target' : ''} ${config.color}`} draggable style={{ '--delay': `${index * 70}ms` } as CSSProperties} onClick={(event) => { event.stopPropagation(); onClick() }} onDoubleClick={onOpen} onMouseEnter={onHover} onMouseLeave={onLeave} onDragStart={onDragStart} onDragOver={(event) => { event.preventDefault(); onDragOver() }} onDrop={(event) => { event.preventDefault(); onDrop() }} onDragEnd={onDragEnd}><div className="node-icon"><Icon size={19} /></div><div className="node-copy"><strong>{node.name}</strong><span>{node.description}</span>{node.kind === 'app' && node.link ? <a className="app-link" title={node.link} href={node.link} target="_blank" rel="noopener noreferrer" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}><ExternalLink size={11} /> Acessar</a> : node.meta && node.meta !== 'Não informado' ? <small>{node.meta}</small> : null}</div>{hasChildren && <ChevronRight className="node-arrow" size={16} />}</button>
}

function FocusNode({ node, nodeRef, label }: { node: MappaNode; nodeRef?: (element: HTMLDivElement | null) => void; label: string }) { const config = kindConfig[node.kind]; const Icon = config.Icon; return <div ref={nodeRef} className={`focus-node ${config.color}`}><div className="node-icon"><Icon size={18} /></div><div><span>{label}</span><strong>{node.name}</strong></div></div> }

function StopNode() { return <div className="stop-node"><div className="stop-mark" /> <div><span>FIM DO FLUXO</span><strong>Não há mais itens relacionados</strong></div></div> }

function SupabaseStatus({ status }: { status: SupabaseHealth }) {
  const labels: Record<SupabaseHealth, string> = {
    checking: 'Verificando conexão com o Supabase',
    connected: 'Supabase conectado',
    unavailable: 'Supabase indisponível',
    'not-configured': 'Supabase não configurado',
    'invalid-config': 'Use uma chave pública do Supabase',
  }
  return <span className={`supabase-status ${status}`}><span className="status-dot" /> {labels[status]}</span>
}

function AccountArea({ userName, open, onToggle, onClose, onLogin, onSignup }: { userName: string | null; open: boolean; onToggle: () => void; onClose: () => void; onLogin: () => void; onSignup: () => void }) {
  if (!userName) return <div className="account-actions"><button className="account-link" type="button" onClick={onLogin}>Acesse sua conta</button><button className="account-link account-link-primary" type="button" onClick={onSignup}>Criar novo cadastro</button></div>
  const initials = userName.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()
  return <div className="account-menu-wrap"><button className="account-trigger" type="button" aria-expanded={open} onClick={onToggle}><span className="account-avatar">{initials}</span><span>{userName}</span><ChevronDown size={15} /></button>{open && <div className="account-menu" onMouseLeave={onClose}><strong>{userName}</strong><span>Conta do usuário</span><button type="button" onClick={() => void supabase?.auth.signOut()}><LogOut size={14} /> Sair</button></div>}</div>
}

function LoadingScreen() {
  return <main className="loading-screen" aria-live="polite"><div className="loading-card"><div className="loading-mark"><img src="/mappa-mark.svg" alt="" /></div><span className="eyebrow">MAPPA</span><h1>Carregando seus mapas</h1><p>Aguarde enquanto consultamos sua arquitetura.</p><span className="loading-spinner" /></div></main>
}

function SharedMapNotFound() {
  return <main className="not-found-screen"><div className="not-found-card"><div className="not-found-mark"><img src="/mappa-mark.svg" alt="" /></div><span className="eyebrow">LINK COMPARTILHADO</span><h1>Mapa não encontrado</h1><p>Este mapa não existe mais ou o link compartilhado está incorreto.</p><a className="primary-button" href="/"><Home size={16} /> Ir para o Mappa</a></div></main>
}

function MapHome({ maps, status, onCreate, onOpen }: { maps: MappaMap[]; status: SupabaseHealth; onCreate: () => void; onOpen: (id: string) => void }) {
  return <main className="map-home"><div className="map-home-inner"><div className="map-home-heading"><div><h1>Arquitetura de aplicações</h1><p>Uma visão clara dos seus sistemas.</p></div>{maps.length > 0 && <button className="primary-button" onClick={onCreate}><Plus size={16} /> Criar mapa</button>}</div>{maps.length === 0 ? <div className="map-empty-state"><div className="empty-mark"><img src="/mappa-mark.svg" alt="" /></div><h2>Crie seu primeiro mapa</h2><button className="primary-button create-map-cta" onClick={onCreate}><Plus size={17} /> Criar mapa</button></div> : <div className="map-cards">{maps.map((map) => <button className="map-card" key={map.id} onClick={() => onOpen(map.id)}><div className="map-card-top"><div className="map-card-mark"><img src="/mappa-mark.svg" alt="" /></div><span className="map-card-arrow"><ChevronRight size={17} /></span></div><div className="map-card-copy"><span className="eyebrow">MAPA DE SISTEMAS</span><h2>{map.name}</h2><p className="map-card-description">{map.description || 'Nenhuma descrição informada.'}</p><p>{map.nodes.length === 0 ? 'Nenhum item cadastrado' : `${map.nodes.length} ${map.nodes.length === 1 ? 'item' : 'itens'} cadastrados`}</p></div><div className="map-card-footer"><span>Mapa disponível</span><span>ABRIR MAPA <ChevronRight size={12} /></span></div></button>)}</div>}</div><footer className="home-footer"><SupabaseStatus status={status} /><span>Mappa · Arquitetura de aplicações</span></footer></main>
}

export default App
