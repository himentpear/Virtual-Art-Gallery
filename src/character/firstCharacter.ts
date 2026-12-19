import type { VisitorProfile, WardrobeSelection } from '../types'

const KEY='hall.character.first.v1'
type FirstCharacter = { profile:VisitorProfile; wardrobe:WardrobeSelection }
const wardrobeSlots = ['head','ponytail','torso','waist','arms','legs','scarfMode','hairDye','garmentDye','scarfDye','headwear','backgear','badge'] as const

export function isSignedVisitor(value:unknown):value is VisitorProfile {
  if(!value || typeof value!=='object')return false
  const p=value as Partial<VisitorProfile>
  return typeof p.passId==='string' && /^CP-2026-[0-9]{4}$/.test(p.passId)
    && typeof p.name==='string' && !!p.name.trim() && typeof p.registeredAt==='string' && !!p.registeredAt.trim()
    && typeof p.title==='string' && typeof p.bio==='string'
    && ['undisclosed','female','male','nonbinary'].includes(p.gender??'')
    && Array.isArray(p.tags) && p.tags.every(t=>typeof t==='string')
}

export function readFirstCharacter():FirstCharacter|null {
  try {
    const raw=localStorage.getItem(KEY)
    if(!raw)return null
    const saved=JSON.parse(raw) as Partial<FirstCharacter>|null
    if(!saved || !isSignedVisitor(saved.profile) || !saved.wardrobe ||
      !wardrobeSlots.every(slot=>typeof saved.wardrobe?.[slot]==='string'))return null
    return {profile:saved.profile,wardrobe:saved.wardrobe}
  } catch {return null}
}

export function rememberFirstCharacter(profile:VisitorProfile,wardrobe:WardrobeSelection) {
  try {
    if(isSignedVisitor(profile) && !readFirstCharacter())
      localStorage.setItem(KEY,JSON.stringify({profile,wardrobe}))
  } catch {
    // Registration still works for the current visit when storage is disabled.
  }
}
