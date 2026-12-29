// The shared contract of the game. The server, the browser and every rule use these types. See docs/game/README.md.
// This file holds no logic beyond constants, and imports nothing that needs a browser, as it also runs on the server.
import type { Kind, Placed } from '../plan/catalog'
import type { Link, LinkKind, Spot } from '../plan/links'

/** Days from one launch window to the next, as in plan/supply. */
export const WINDOW_DAYS = 780
/** Robots and cargo land on day 0, people may land on day 780, and the game is won on day 1560. */
export const LAST_DAY = WINDOW_DAYS * 2
/** Game days that pass in one second at speed 1: a whole game takes about 40 minutes. */
export const DAYS_PER_SECOND = 0.65
export const SPEEDS = [0, 1, 2, 4] as const
export type Speed = (typeof SPEEDS)[number]
export const MAX_PLAYERS = 4
/** The people who land in the second window. */
export const CREW = 4

export type Job = 'power' | 'supplies' | 'builder' | 'robots'
export const JOBS: Job[] = ['power', 'supplies', 'builder', 'robots']

export interface Player { id: string; /** 1 to 20 plain characters. */ name: string; /** A job is a suggestion: anybody may do anything. */ job: Job | null; /** 0 to 3, for the colour. */ seat: number; ready: boolean; online: boolean }

/** Stores that run down. oxygen, water, food and fuel in kg, energy in kWh, parts in kg of spare parts. */
export type Resource = 'oxygen' | 'water' | 'food' | 'fuel' | 'energy' | 'parts'
export const RESOURCES: Resource[] = ['oxygen', 'water', 'food', 'fuel', 'energy', 'parts']

/** A placed object in the game. It works only when built is 1, health is above 0 and off is not set. */
export interface GameItem extends Placed { /** 0 to 1. */ built: number; /** 0 to 1. */ health: number; /** Dust on solar panels, 0 to 1. */ dust?: number; /** Switched off by a player. */ off?: boolean }
export interface GameLink extends Link { built: number }

export type TaskKind = 'unload' | 'build' | 'link' | 'dig' | 'repair' | 'clean'
/** Work for robots. Hours are hours a person would take, as in plan/settings ("setup", "robot"). */
export interface Task { id: string; kind: TaskKind; /** The item, link or ship it is for. */ target: string; hours: number; done: number; /** Lower goes first. */ order: number; /** Ids of the units on it. */ units: string[] }
/** A robot team, digger, truck or rover. Its item gives its home; this gives where it is now. */
export interface Unit { id: string; kind: Extract<Kind, 'robot' | 'digger' | 'truck' | 'rover'>; lon: number; lat: number; heading: number; /** 0 to 1. */ charge: number; task: string | null; /** Told where to go by a player. */ goal: Spot | null; state: 'idle' | 'moving' | 'working' | 'charging' | 'broken' }

export type EventKind = 'storm' | 'breakdown' | 'leak' | 'flare' | 'quake' | 'delay'
export interface GameEvent { id: string; kind: EventKind; /** The day it began and ends. */ from: number; until: number; target?: string; /** 0 to 1. */ strength: number; text: string }

/** What the next Starships bring, in pieces of each kind and kg of stores. */
export interface Manifest { kinds: Partial<Record<Kind, number>>; stores: Partial<Record<Resource, number>>; crew: number }
export interface GameShip { id: string; /** 0, 1 or 2. */ window: number; lands: number; landed: boolean; manifest: Manifest; /** The placed Starship, once down. */ item: string | null }

export interface Crew { /** People on Mars. */ there: number; lost: number; /** 0 to 1: falls when something they need runs out. */ health: number; /** mSv taken by each person so far. */ dose: number; /** Days that an emergency reserve has been in use, and calm days since. */ low?: Partial<Record<'oxygen' | 'water' | 'food' | 'heat', { used: number; calm: number }>> }

export interface LogLine { id: number; day: number; tone: 'info' | 'good' | 'warn' | 'bad'; text: string; /** Player id, when somebody did it. */ by?: string }

export interface GameState {
  version: 1
  code: string
  seed: number
  phase: 'lobby' | 'playing' | 'won' | 'lost'
  /** Why it ended, in one plain sentence. */
  ending: string | null
  day: number
  speed: Speed
  /** Middle of the base. */
  site: Spot
  host: string
  players: Player[]
  items: GameItem[]
  links: GameLink[]
  ships: GameShip[]
  /** Unpacked objects that wait to be placed. */
  stock: Partial<Record<Kind, number>>
  stores: Record<Resource, number>
  tasks: Task[]
  units: Unit[]
  events: GameEvent[]
  crew: Crew
  /** The order for the next window, which everybody edits together. */
  order: Manifest
  log: LogLine[]
  /** Goes up for every new id. Make ids with nextId from rules/kit. */
  made: number
}

/** What a player can ask for. The server checks every one. */
export type Command =
  | { type: 'join'; name: string } | { type: 'leave' } | { type: 'rename'; name: string } | { type: 'job'; job: Job | null } | { type: 'ready'; ready: boolean }
  | { type: 'start' } | { type: 'speed'; speed: Speed }
  | { type: 'place'; kind: Kind; lon: number; lat: number; heading: number; /** Degrees, measured by the browser. */ slope?: number }
  | { type: 'move'; id: string; lon: number; lat: number; heading: number } | { type: 'remove'; id: string }
  | { type: 'link'; kind: LinkKind; from: string | null; to: string | null; pts: Spot[] } | { type: 'unlink'; id: string }
  | { type: 'switch'; id: string; off: boolean }
  | { type: 'send'; unit: string; to: Spot | null } | { type: 'assign'; unit: string; task: string | null } | { type: 'first'; task: string }
  | { type: 'repair'; id: string } | { type: 'clean'; id: string }
  | { type: 'order'; manifest: Manifest } | { type: 'crew'; crew: number }
  | { type: 'chat'; text: string }
export type CommandType = Command['type']
export type CommandOf<T extends CommandType> = Extract<Command, { type: T }>

/** Rates per day, and how well each thing works. Worked out by rules/economy from the state. */
export interface Flow {
  made: Record<Resource, number>
  used: Record<Resource, number>
  /** kW made, wanted, and the share of need met (0 to 1). */
  power: { made: number; need: number; share: number }
  /** Days until each store is empty at this rate. Infinity when it grows. */
  left: Record<Resource, number>
  beds: number
  /** 0 to 1 for each item id: how well it works now. */
  works: Record<string, number>
}

/** What every rule gets on a tick. Rules change the state they are given. */
export interface Tick { /** Days since the last tick, at most 1. */ days: number; random: () => number; flow: Flow; log: (tone: LogLine['tone'], text: string, by?: string) => void }
export interface Ask { player: Player; log: Tick['log'] }
/** Handles a command by changing the state, or returns a short, plain reason why not. */
export type Handler<T extends CommandType> = (s: GameState, c: CommandOf<T>, ask: Ask) => string | void
export type Handlers = { [T in CommandType]?: Handler<T> }
/** Each file in rules/ exports one of these. */
export interface Rule { step?: (s: GameState, t: Tick) => void; commands?: Handlers }

/** One thing that has to be true before people may fly, or to win. */
export interface Goal { id: string; text: string; ok: boolean; /** 0 to 1. */ part: number; fix?: string }

/** What changed since the last message. whole replaces a value. In lists, set holds new and changed things, and ids is the new order, left out when it is the same. */
export interface Part { whole?: Partial<GameState>; lists?: Partial<Record<keyof GameState, { ids?: (string | number)[]; set?: { id: string | number }[] }>> }

/** Between browser and server, as JSON text. */
export type ToServer = { t: 'hello'; /** Kept by the browser to come back as the same player. */ key: string; name: string } | { t: 'do'; n: number; c: Command } | { t: 'point'; at: Spot | null } | { t: 'ping'; at: number }
export type ToClient = { t: 'welcome'; you: string; state: GameState } | { t: 'state'; state: GameState } | { t: 'part'; part: Part } | { t: 'no'; n: number; why: string } | { t: 'point'; who: string; at: Spot | null } | { t: 'pong'; at: number } | { t: 'bye'; why: 'full' | 'gone' | 'busy' | 'old' }

/** Checked numbers for one kind of object. */
export interface Spec {
  kind: Kind
  /** Tonnes as delivered. */
  mass: number
  size: { w: number; d: number; h: number }
  /** kW drawn when working, negative when it makes power. */
  kw: number
  /** Metres a second, for things that move. */
  speed?: number
  /** kWh in its battery. */
  battery?: number
  /** Expected days between faults, for one object. */
  faults: number
  /** Everything else worth knowing: what it makes, holds or lifts, with units in the name. */
  more?: Record<string, number>
  /** Where each number comes from. guess is true when no source was found and it is our own estimate. */
  sources: { field: string; text: string; link?: string; guess?: boolean }[]
}
