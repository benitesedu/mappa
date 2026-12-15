import { requireSupabase } from './supabase'

export type NodeKind = 'app' | 'menu' | 'feature' | 'api' | 'api_query' | 'api_persistence' | 'database'

export type MappaNode = {
  id: string
  map_id: string
  parent_id: string | null
  kind: NodeKind
  name: string
  description: string
  share_token: string
  meta: string | null
  link: string | null
  position_x: number
  position_y: number
}

export type MappaMap = {
  id: string
  workspace_id: string
  name: string
  description: string
  created_by: string
  created_at: string
  updated_at: string
}

export type MappaMapWithNodes = MappaMap & {
  nodes: Array<{
    id: string
    parentId: string | null
    kind: NodeKind
    name: string
    description: string
    meta?: string
    link?: string
  }>
}

export async function listMaps(workspaceId: string) {
  const { data, error } = await requireSupabase()
    .from('maps')
    .select('*')
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: true })

  if (error) throw error
  return data as MappaMap[]
}

export async function getMapNodes(mapId: string) {
  const { data, error } = await requireSupabase()
    .from('map_nodes')
    .select('*')
    .eq('map_id', mapId)
    .order('created_at', { ascending: true })

  if (error) throw error
  return data as MappaNode[]
}

export async function createMap(workspaceId: string, name: string, description: string) {
  const { data: userData, error: userError } = await requireSupabase().auth.getUser()
  if (userError) throw userError
  if (!userData.user) throw new Error('É necessário estar autenticado para criar um mapa.')

  const { data, error } = await requireSupabase()
    .from('maps')
    .insert({ workspace_id: workspaceId, name, description, created_by: userData.user.id })
    .select()
    .single()

  if (error) throw error
  return data as MappaMap
}

export async function loadMapsForCurrentUser(): Promise<MappaMapWithNodes[] | null> {
  const client = requireSupabase()
  const { data: userData, error: userError } = await client.auth.getUser()
  if (userError) throw userError
  if (!userData.user) return null

  const { data: maps, error: mapsError } = await client
    .from('maps')
    .select('*')
    .order('created_at', { ascending: true })
  if (mapsError) throw mapsError

  const mapIds = (maps ?? []).map((map) => map.id)
  const { data: nodes, error: nodesError } = mapIds.length
    ? await client.from('map_nodes').select('*').in('map_id', mapIds).order('position_y', { ascending: true }).order('created_at', { ascending: true })
    : { data: [], error: null }
  if (nodesError) throw nodesError

  return (maps ?? []).map((map) => ({
    ...map,
    nodes: (nodes ?? []).filter((node) => node.map_id === map.id).map((node) => ({
      id: node.id,
      parentId: node.parent_id,
      kind: node.kind as NodeKind,
      name: node.name,
      description: node.description,
      meta: node.meta ?? undefined,
      link: node.link ?? undefined,
    })),
  })) as MappaMapWithNodes[]
}

export async function loadSharedMap(shareToken: string): Promise<MappaMapWithNodes | null> {
  const { data, error } = await requireSupabase().rpc('get_shared_map', { target_share_token: shareToken })
  if (error) throw error
  if (!data?.map) return null

  return {
    ...data.map,
    nodes: (data.nodes ?? []).map((node: MappaNode) => ({
      id: node.id,
      parentId: node.parent_id,
      kind: node.kind,
      name: node.name,
      description: node.description,
      meta: node.meta ?? undefined,
      link: node.link ?? undefined,
    })),
  } as MappaMapWithNodes
}

export async function createMapForCurrentUser(name: string, description: string): Promise<MappaMapWithNodes> {
  const client = requireSupabase()
  const { data: userData, error: userError } = await client.auth.getUser()
  if (userError) throw userError
  if (!userData.user) throw new Error('É necessário estar autenticado para criar um mapa.')

  const { data: workspace, error: workspaceError } = await client
    .from('workspaces')
    .select('id')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (workspaceError) throw workspaceError

  let workspaceId = workspace?.id
  if (!workspaceId) {
    const { data: createdWorkspaceId, error: createWorkspaceError } = await client
      .rpc('create_personal_workspace', { workspace_name: 'Meu espaço de trabalho' })
    if (createWorkspaceError) throw createWorkspaceError
    workspaceId = createdWorkspaceId
  }

  const { data, error } = await client
    .from('maps')
    .insert({ workspace_id: workspaceId, name, description, created_by: userData.user.id })
    .select('*')
    .single()
  if (error) throw error
  return { ...data, nodes: [] } as MappaMapWithNodes
}

export async function createNode(input: {
  mapId: string
  parentId?: string | null
  kind: NodeKind
  name: string
  description?: string
  meta?: string
  link?: string
}) {
  const { data, error } = await requireSupabase()
    .from('map_nodes')
    .insert({
      map_id: input.mapId,
      parent_id: input.parentId ?? null,
      kind: input.kind,
      name: input.name,
      description: input.description ?? 'Novo item do mapa',
      meta: input.meta ?? null,
      link: input.link ?? null,
    })
    .select()
    .single()

  if (error) throw error
  return data as MappaNode
}

export async function updateNode(nodeId: string, input: {
  kind: NodeKind
  name: string
  description?: string
  meta?: string
  link?: string
}) {
  const { data, error } = await requireSupabase()
    .from('map_nodes')
    .update({
      kind: input.kind,
      name: input.name,
      description: input.description ?? 'Novo item do mapa',
      meta: input.meta ?? null,
      link: input.link ?? null,
    })
    .eq('id', nodeId)
    .select()
    .single()

  if (error) throw error
  return data as MappaNode
}

export async function deleteNode(nodeId: string) {
  const { error } = await requireSupabase().from('map_nodes').delete().eq('id', nodeId)
  if (error) throw error
}

export async function updateNodeOrder(mapId: string, nodeIds: string[]) {
  const client = requireSupabase()
  const results = await Promise.all(nodeIds.map((nodeId, index) => client
    .from('map_nodes')
    .update({ position_y: index })
    .eq('id', nodeId)
    .eq('map_id', mapId)))
  const failed = results.find((result) => result.error)
  if (failed?.error) throw failed.error
}
