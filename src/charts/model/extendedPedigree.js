import {FamilyGraph} from './FamilyGraph.js'

const partners = family => [family.father_handle, family.mother_handle]
const children = family => (family.child_ref_list ?? []).map(child => child.ref)

export function extendNavigatorData(
  result,
  {grampsId, values, appState, current}
) {
  return extendPedigree(
    result,
    grampsId,
    appState.i18n?.lang,
    path => appState.apiGet(path),
    current,
    values.descendants,
    values.expandPartner ? values.ancestors : 0
  )
}

// Walk upwards only through the requested pedigree. Descendants already
// come from the chart query.
export async function extendPedigree(
  result,
  id,
  lang,
  get,
  current,
  maxDescendants = Infinity,
  maxAncestors = 0
) {
  const graph = new FamilyGraph(result.data)
  const root = graph.personByGrampsId(id)
  if (!root) return result
  const missing = new Set()
  const add = handle => {
    if (handle && !graph.person(handle)) missing.add(handle)
  }
  const ancestors = new Set([root.handle])
  for (const handle of ancestors) {
    const family = graph.person(handle)?.extended?.primary_parent_family
    if (family && partners(family).some(parent => graph.person(parent))) {
      children(family).forEach(add)
      partners(family)
        .filter(parent => graph.person(parent))
        .forEach(parent => ancestors.add(parent))
    }
  }
  // Count parent-child edges, with the selected person at depth zero.
  // A breadth-first walk gives the shortest depth even with pedigree collapse.
  const depths = new Map([[root.handle, 0]])
  for (const [handle, depth] of depths) {
    if (depth >= maxDescendants) continue
    for (const child of graph.children(handle)) {
      if (graph.person(child) && !depths.has(child))
        depths.set(child, depth + 1)
    }
  }
  const data = result.data.filter(
    p => ancestors.has(p.handle) || depths.has(p.handle)
  )
  const seen = new Map(data.map(person => [person.handle, person]))
  async function load(handles) {
    for (let i = 0; i < handles.length && current(); i += 80) {
      const batch = handles
        .slice(i, i + 80)
        .map(encodeURIComponent)
        .join(',')
      const response = await get(
        `/api/people/?handles=${batch}&locale=${
          lang || 'en'
        }&profile=self&extend=event_ref_list,primary_parent_family,family_list,parent_family_list`
      )
      if (!response.data) return response
      for (const person of response.data) {
        if (!seen.has(person.handle)) {
          const entry = {
            ...person,
            navigatorSibling: missing.has(person.handle),
          }
          seen.set(person.handle, entry)
          data.push(entry)
        }
      }
    }
    return null
  }
  // Keep the co-parents of visible children. If there are no children
  // and only one known partner, the couple still has two pedigrees.
  const couples = graph.partnerFamilies(root.handle)
  const spouses = new Set()
  const candidates = new Set()
  for (const family of couples) {
    for (const partner of partners(family)) {
      if (!partner || partner === root.handle) continue
      candidates.add(partner)
      if (children(family).some(child => seen.has(child))) spouses.add(partner)
    }
  }
  if (!spouses.size && candidates.size === 1)
    candidates.forEach(h => spouses.add(h))
  const requested = new Set(seen.keys())
  async function fetchMissing(handles) {
    const next = []
    for (const h of handles) {
      if (!h || requested.has(h)) continue
      requested.add(h)
      next.push(h)
    }
    return load(next)
  }
  const error = await fetchMissing([...missing, ...spouses])
  if (error) return error

  // Both partners start at generation zero. Fetch one level at a time,
  // never following a sibling's unions or a partner's other marriages.
  let level = spouses
  const visited = new Set()
  for (let depth = 0; level.size && current(); depth += 1) {
    const parents = new Set()
    const siblings = new Set()
    for (const handle of level) {
      const person = seen.get(handle)
      if (!person || visited.has(handle)) continue
      visited.add(handle)
      if (person.navigatorSibling) person.navigatorSibling = false
      if (depth >= maxAncestors) continue
      const family = person.extended?.primary_parent_family
      if (!family || !partners(family).some(Boolean)) continue
      partners(family)
        .filter(Boolean)
        .forEach(h => parents.add(h))
      children(family)
        .filter(h => h !== handle)
        .forEach(h => siblings.add(h))
    }
    siblings.forEach(h => missing.add(h))
    const failure = await fetchMissing([...parents, ...siblings])
    if (failure) return failure
    level = parents
  }
  return {...result, data}
}

export function branchHints(person, visible) {
  const hidden = h => h && !visible.has(h)
  const families = person.extended?.families ?? []
  const parents = [
    person.extended?.primary_parent_family,
    ...(person.extended?.parent_families ?? []),
  ]
  return {
    partner: families.some(f => partners(f).some(hidden)),
    children: families.some(f => children(f).some(hidden)),
    parents: parents.some(f => f && partners(f).some(hidden)),
  }
}
