import assert from 'node:assert/strict'
import { runnerImport } from 'vite'
const {readFirstCharacter,rememberFirstCharacter,isSignedVisitor}=(await runnerImport('./src/character/firstCharacter.ts')).module
const map=new Map()
globalThis.localStorage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}
const profile={passId:'CP-2026-1234',name:'First',title:'Visitor',gender:'undisclosed',bio:'',tags:[],registeredAt:'10:23'}
const wardrobe=Object.fromEntries(['head','ponytail','torso','waist','arms','legs','scarfMode','hairDye','garmentDye','scarfDye','headwear','backgear','badge'].map(x=>[x,'default']))
assert.equal(readFirstCharacter(),null)
assert.equal(isSignedVisitor({...profile,registeredAt:''}),false)
rememberFirstCharacter({...profile,registeredAt:''},wardrobe)
assert.equal(map.size,0)
rememberFirstCharacter(profile,wardrobe)
rememberFirstCharacter({...profile,name:'Second'},{...wardrobe,torso:'different'})
assert.deepEqual(readFirstCharacter(),{profile,wardrobe})
map.set('hall.character.first.v1','{broken')
assert.equal(readFirstCharacter(),null)
rememberFirstCharacter(profile,wardrobe)
assert.equal(readFirstCharacter().profile.name,'First')
globalThis.localStorage={getItem:()=>{throw Error('disabled')},setItem:()=>{throw Error('disabled')}}
assert.equal(readFirstCharacter(),null)
assert.doesNotThrow(()=>rememberFirstCharacter(profile,wardrobe))
console.log('First-character storage passed: empty, unsigned, immutable, corrupt, unavailable.')
