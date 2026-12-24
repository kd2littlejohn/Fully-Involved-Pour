import type { EventGraduation } from '../features/party/graduation'
/**
 * Mirrors the existing Firestore schema exactly (see app.js's normalizeBottle /
 * savePourStory / userDocRef). Field names — including pre-existing
 * inconsistencies like the parallel coreBar/coreBarScore, buyAgain/wouldBuyAgain,
 * and categories[]/category pairs — are intentionally preserved as-is. Schema
 * cleanup is a separate, explicitly-approved change, not part of this rebuild.
 */

export type BottleStatus = 'open' | 'sealed' | 'wishlist' | 'finished' | 'incoming'
export type FillLevel = 'full' | 'three-quarter' | 'half' | 'quarter' | 'empty'
export type PourStyle = 'daily' | 'share' | 'special' | 'cocktail'
export type PourTier = 'crowd' | 'reserve' | 'vip'
export type BuyAgain = 'absolutely' | 'probably' | 'maybe' | 'probably-not' | 'no'
// Bottle-level "Your Take" fields — deliberately distinct from Pour's own
// buyAgain (a per-pour, in-the-moment reaction) since these represent the
// user's settled verdict on the bottle as a whole, set directly on Bottle
// Details rather than during a pour.
export type BottleBuyAgain = 'absolutely' | 'at-msrp' | 'maybe' | 'probably-not' | 'no'
export type WouldReplace = 'yes' | 'maybe' | 'no'

// How hard a bottle is to actually get — a settled, owner-confirmed
// classification, distinct from an AI-proposed guess (see RaritySuggestion
// below) which never counts as classified until explicitly accepted.
// 'allocated' was removed as its own level — a bottle already confirmed
// that way reads as 'rare' instead (see confirmedRarityOf in
// features/rarity/rarityFields.ts), never as an invalid/undefined value.
export type BottleRarity = 'common' | 'uncommon' | 'rare' | 'unicorn'
// 'manual' = the owner picked a level directly. 'suggested-confirmed' = the
// owner accepted an AI suggestion as-is — the confidence/reason it came
// with are preserved. There's no third "ai" source: an unaccepted
// suggestion never sets `rarity` at all, it only ever populates
// `raritySuggestion`.
export type BottleRaritySource = 'manual' | 'suggested-confirmed'
export type RarityConfidence = 'high' | 'medium' | 'low'

// A pending, NOT-yet-reviewed rarity classification proposed by the AI
// classifier (functions/rarityLogic.js) — kept entirely separate from the
// confirmed `rarity`/`raritySource`/etc. fields on Bottle below, so an
// unaccepted suggestion can never be mistaken for (or silently promoted
// into) a real classification. `rarity: null` means the classifier
// declined rather than guessing (see functions/rarityLogic.js) — that is
// itself a valid, storable suggestion outcome, not an error.
export interface RaritySuggestion {
  rarity: BottleRarity | null
  confidence: RarityConfidence
  reason: string
  normalizedBottleName?: string
  // What bottle-identity fields this suggestion was generated for (see
  // features/rarity/rarity.ts rarityIdentityKey) — compared against the
  // bottle's CURRENT identity to decide whether this suggestion is still
  // valid or has gone stale and needs refreshing.
  identityKey: string
  generatedAt: number
  classifierVersion: string
}

export interface GalleryPhoto {
  url: string
  caption?: string
  // Storage object path behind url — see Memory.photoStoragePath for why.
  storagePath?: string
}

export type ImageProcessingStatus = 'ready' | 'failed'

export interface Bottle {
  id: string
  name: string
  distillery?: string
  type?: string
  region?: string
  // The canonical My Bar / Bottle Details display image — a standardized
  // 4:5 FIP-treated shot (see features/photoUpload/standardizeBottlePhoto.ts)
  // whenever the photo came through the standardization pipeline, so every
  // card looks consistent regardless of how the original photo was taken.
  imageUrl?: string
  // The user's original, unprocessed upload — preserved so a photo is never
  // lost even if standardization fails or looks worse than the source.
  originalImageUrl?: string
  // Storage object paths behind imageUrl/originalImageUrl — see
  // Memory.photoStoragePath for why these are kept alongside the URLs.
  imageStoragePath?: string
  originalImageStoragePath?: string
  // Outcome of standardizing the *current* imageUrl. 'ready' = background
  // removed and centered on the FIP canvas; 'failed' = the plain original
  // was composited onto the same 4:5 canvas instead (still consistent
  // sizing/background, just not background-cleaned) — standardization is
  // synchronous and awaited before a bottle is ever saved, so there is no
  // 'pending'/'processing' state to persist here.
  imageProcessingStatus?: ImageProcessingStatus
  proof?: number
  price?: number
  msrp?: number
  mashBillCorn?: number
  mashBillRyeWheat?: number
  mashBillMalted?: number
  rating?: number
  status: BottleStatus
  ageStatement?: string
  storeLocation?: string
  shelf?: string
  quantity?: number
  fillLevel?: FillLevel
  bottleSize?: number
  purchaseDate?: string
  openedDate?: string
  expectedDate?: string
  finishedDate?: string
  categories?: string[]
  category?: string
  pourStyle?: PourStyle
  pourTier?: PourTier
  coreBar?: boolean
  coreBarScore?: number
  priority?: number
  legacyShelf?: boolean
  // Short "why it matters" line — the quote shown on My Bar's Legacy Bottle
  // card (and the field the original app wrote).
  legacyShelfReason?: string
  // The Legacy Story: the memory and personal significance of the bottle,
  // deliberately kept apart from tasting `notes`/`flavors` (how it tastes).
  // Like legacyShelfReason these stay on the bottle when Legacy status is
  // removed or moved to another bottle, so re-designating it restores them.
  legacyStoryTitle?: string
  legacyStory?: string
  // Optional meaningful details: the occasion or person behind it, and the
  // date it became meaningful (YYYY-MM-DD, like the other bottle dates).
  legacyOccasion?: string
  legacyDate?: string
  legacyStoryUpdatedAt?: number
  flavors?: string[]
  notes?: string
  gallery?: GalleryPhoto[]
  favorite?: boolean
  createdAt?: number
  buyAgain?: BottleBuyAgain
  wouldReplace?: WouldReplace
  // Confirmed rarity classification — the only rarity state that ever
  // counts on the rarity chart/badges. `rarity` is only ever set together
  // with `raritySource`; when `raritySource === 'suggested-confirmed'`,
  // `rarityConfidence`/`rarityReason` mirror the accepted suggestion's own
  // values. A manual change always clears `rarityConfidence`/`rarityReason`
  // (stale AI confidence must never survive a manual override) and any
  // pending `raritySuggestion`.
  rarity?: BottleRarity
  raritySource?: BottleRaritySource
  rarityConfidence?: RarityConfidence
  rarityReason?: string
  rarityConfirmedAt?: number
  // A fetched-but-not-yet-reviewed suggestion — never itself confirmation.
  // Persisted as soon as it's fetched (not just on accept) so a bulk
  // review run that's interrupted can resume without re-requesting it.
  raritySuggestion?: RaritySuggestion
  // UPC/EAN this bottle was originally added from, if any — the barcode
  // scan flow that used to write this has been removed, but the field
  // stays so existing bottles that already have one don't lose it.
  upc?: string
  // Multiple physical bottles of this same expression — absent for every
  // bottle added at quantity 1 (the common case), which keeps `status`,
  // `purchaseDate`, `price`, `storeLocation`, `openedDate`, `finishedDate`,
  // and `fillLevel` above the single source of truth exactly as before this
  // existed. Once `instances` is present, those top-level fields become a
  // read-only compatibility rollup (kept in sync by the mutators so old
  // call sites — My Bar filters, journey stage, Discover/Friends previews —
  // never need to become instance-aware) and must never be written to
  // directly; edit a specific instance instead (see
  // features/bottleInstances/selectors.ts).
  instances?: BottleInstance[]
  // The instance currently being poured from/tracked as "active." Only ever
  // references an OPEN instance — undefined whenever no instance is open,
  // never defaulted to instance 1 just because it exists. More than one
  // instance may be open at once (a user can confirm opening a second), in
  // which case this is just the most recently opened/selected one; pour
  // logging still resolves and asks when more than one is actually open.
  activeInstanceId?: string
}

// One physical bottle of an expression a user owns — see `Bottle.instances`.
export interface BottleInstance {
  id: string
  // In practice always 'sealed' | 'open' | 'finished' — reuses BottleStatus
  // rather than a narrower type so existing status-label/tone maps work
  // unchanged; 'wishlist'/'incoming' are never set on an instance.
  status: BottleStatus
  // Optional short identifier for telling instances apart when they really
  // are different (a store pick, a specific batch) — "Bottle #2" is always
  // the default label; this appends " — {label}" when set.
  label?: string
  purchaseDate?: string
  price?: number
  storeLocation?: string
  openedDate?: string
  finishedDate?: string
  fillLevel?: FillLevel
  notes?: string
  createdAt: number
}

// Notes that AI Tasting Note can write.
export type AiNoteField = 'noseNotes' | 'palateNotes' | 'finishNotes'

export interface FipBreakdown {
  nose: number
  palate: number
  finish: number
  complexity: number
  value: number
  // Absent when the pour isn't rated.
  total?: number
  noseAromas: string[]
  palateFlavors: string[]
  noseNotes?: string
  palateNotes?: string
  finishNotes?: string
  complexityNotes?: string
  // Structured Finish descriptors (Short/Long/Oaky/...), mirroring
  // noseAromas/palateFlavors — optional, absent on every pour saved before
  // this field existed.
  finishTags?: string[]
  // Which notes are still exactly as AI Tasting Note wrote them. They are
  // shown like any note but not counted as the user's own flavors. Absent on
  // pours saved before this field existed.
  aiNoteFields?: AiNoteField[]
}

export interface Pour {
  id: string
  bottleId: string
  // Which physical bottle this pour came from, when resolvable — optional
  // and absent on every pour saved before multi-instance bottles existed,
  // and on any pour against a bottle that never went past quantity 1.
  // Pour count/current score/journey stage all roll up by bottleId alone
  // (the expression), never by this — this only exists so a future
  // per-instance Journey breakdown has the data to work with.
  bottleInstanceId?: string
  date: string
  ounces?: number
  // Absent on a pour saved without a score. Read it through ratingOf()
  // (features/fip/rating.ts): older unscored pours hold 0 instead.
  rating?: number
  occasion?: string
  notes?: string
  companion?: string
  // Real FIP friends tagged as present for this pour (see
  // data/repositories/sharedMoments.ts) — deliberately separate from the
  // free-text `companion` field above, which every existing selector
  // (getCompanionStats, "Shared Pour" tagging, "most shared bottle")
  // already treats as a single string. Tagging someone here creates a
  // SharedMoment they can view/react/comment on; it never touches or
  // replaces `companion`.
  sharedWithUids?: string[]
  // Structured "Poured With" contacts (see features/pourWizard/pourPeople.ts)
  // — the source of truth going forward, distinct from both `companion`
  // (kept in sync as a mirrored comma-joined string so every existing
  // reader keeps working unchanged) and `sharedWithUids` (real FIP friend
  // accounts, for social sharing — a different concept entirely, untouched
  // by this field). Absent on pours saved before this feature existed.
  pouredWith?: PourPersonRef[]
  location?: string
  mood?: string
  glass?: string
  weather?: string
  memory?: string
  photoUrl?: string
  // A single richer "moment" photo for this specific pour (see
  // data/repositories/pourMemoryPhoto.ts and features/pourWizard/
  // MemoryPhotoField.tsx) — distinct from the plain `photoUrl` above, which
  // stays exactly as Quick Pour's own simpler fast-path field. Prefer
  // `memoryPhoto?.url ?? photoUrl` wherever a pour's photo is displayed, so
  // both old and new pours render through one path. Never used as anyone's
  // contact avatar, and never replaced by one.
  memoryPhoto?: PourMemoryPhoto
  buyAgain?: BuyAgain
  wouldBuyAgain?: boolean
  fip: FipBreakdown
  // Manual "Feature This Memory" override for Journey's card feed (see
  // features/journal/journeyCardVariant.ts) — lets a user pin a pour to the
  // larger cinematic treatment regardless of score/status, and un-pin it
  // later. Absent/false means the automatic rules alone decide.
  isFeatured?: boolean
  // FIP's own reflection of this pour's tasting notes/tags, generated
  // asynchronously after the pour is already saved (see
  // data/repositories/tastingSummary.ts and features/pourWizard/
  // tastingSummaryOnSave.ts) — never invents a flavor the user didn't
  // tag/write. Absent until generated; sourceHash gates regeneration so it
  // only runs again when the tasting-relevant fields actually change.
  aiSummary?: PourAiSummary
}

export interface PourAiSummary {
  text: string
  sourceHash: string
  generatedAt: number
}

// A lightweight reference to a PourPerson on one specific pour — a name
// snapshot (so a pour's "With" row never goes blank if a person is later
// renamed or somehow removed) plus an optional link back to the reusable
// contact record. `personId` is absent for a still-unlinked legacy name
// parsed from an old pour's `companion` string that doesn't (yet) match any
// saved PourPerson.
export interface PourPersonRef {
  personId?: string
  name: string
}

// A single event-specific photo attached to one pour — never reused as
// anyone's avatar, and never overwritten by one. See features/pourWizard/
// MemoryPhotoField.tsx.
export interface PourMemoryPhoto {
  url: string
  storagePath?: string
  createdAt: number
}

// A reusable "Poured With" contact — informal, not a real FIP account (that
// concept is `sharedWithUids`/Friends, entirely separate). The same person
// record is referenced by every pour they're tagged on, so their avatar
// only ever needs to be uploaded once. See features/pourWizard/
// pourPeople.ts.
export interface PourPerson {
  id: string
  name: string
  // Precomputed once at create/rename time (trim + lowercase + collapsed
  // whitespace) so duplicate-detection never has to re-derive it from every
  // existing person on every keystroke.
  normalizedName: string
  photoUrl?: string
  // The Storage object path behind photoUrl, kept so a later replace/remove
  // can delete the exact old file (see features/photoUpload/uploadPhoto.ts's
  // deletePhotoIfSafe) instead of just orphaning it.
  photoStoragePath?: string
  createdAt: number
}

export interface Memory {
  id: string
  title: string
  date: string
  location?: string
  people: string[]
  bottleId?: string
  occasion?: string
  story: string
  photoUrl?: string
  // The Storage object path behind photoUrl — kept so deleting/replacing
  // the photo can remove the exact underlying file, not just stop
  // referencing its URL. Absent for legacy photos uploaded before this
  // field existed, or under mock auth.
  photoStoragePath?: string
  createdAt?: number
}

// A single pour-in event. Snapshots the source bottle's name/proof at the
// moment it was added so the blend's own history stays accurate even if
// that bottle is later renamed, re-proofed, or deleted from My Bar —
// sourceBottleId is only ever used to link back to the live bottle (see
// selectors.ts resolveAdditionSourceBottle) and is never assumed valid.
export interface BlendAddition {
  id: string
  sourceBottleId?: string
  // Which physical bottle of sourceBottleId this addition was poured from,
  // when the source bottle has multiple instances and it was resolvable —
  // never fabricated, absent when the source has no instances or wasn't
  // resolvable.
  sourceBottleInstanceId?: string
  canonicalBottleId?: string
  bottleName: string
  proof?: number
  amountMl: number
  date: string
  // Shown in the Blend Timeline as "Why I Added It".
  note?: string
  createdAt: number
}

export interface InfinityTasting {
  id: string
  date: string
  // A single direct 0-10 score — same convention as Quick Pour, not the
  // full 5-component FIP breakdown (see LogTastingPage for why).
  score: number
  noseAromas: string[]
  noseNotes?: string
  palateFlavors: string[]
  palateNotes?: string
  finishNotes?: string
  finishTags?: string[]
  overallNotes?: string
  photoUrl?: string
  photoStoragePath?: string
  companion?: string
  createdAt: number
}

export type BatchStatus = 'active' | 'complete'

export type BlendGoal = 'sweeter' | 'more-oak' | 'more-spice' | 'higher-proof' | 'smoother' | 'more-complexity' | 'experimenting'

// A batch is what "Start New Batch" rotates — the vessel (InfinityBottle)
// is the long-lived named thing; each batch is one blend-and-taste cycle
// within it. Completed batches are never edited or overwritten once a new
// one starts (see startNewBatch in useUserData.tsx).
export interface InfinityBatch {
  id: string
  name?: string
  goal?: BlendGoal
  status: BatchStatus
  startedAt: number
  completedAt?: number
  additions: BlendAddition[]
  tastings: InfinityTasting[]
}

export interface InfinityBottle {
  id: string
  name: string
  photoUrl?: string
  photoStoragePath?: string
  capacityMl?: number
  // The whole vessel, not a single batch — drives the Active/Archived tabs
  // on the Infinity Bottles home screen.
  archived: boolean
  createdAt: number
  // Newest last; the current batch (if the vessel isn't archived) is
  // batches[batches.length - 1].
  batches: InfinityBatch[]
}

export interface CustomLibraryEntry {
  name: string
  distillery?: string
}

// A tasting saved from a hosted event (Party Mode) to the taster's own
// history: a snapshot, never a live reference, and never an inventory
// change. `id` is `party:{partyId}:{categoryId}:{label}`, so saving again
// updates the same record instead of adding a duplicate. When the bottle is
// also in the taster's My Bar, `bottleId` links it there.
export interface SavedTasting {
  id: string
  source: 'party'
  format: 'blind' | 'regular'
  partyId: string
  eventName: string
  hostName?: string
  categoryId: string
  categoryName: string
  label: string
  // The day it was tasted (YYYY-MM-DD), not the day it was saved.
  date: string
  bottle: { name: string; distillery?: string; type?: string; age?: string; proof?: number; imageUrl?: string }
  bottleId?: string
  overall: number
  nose?: number
  palate?: number
  finish?: number
  complexity?: number
  // FIP Value / Buy Again, 0-10 as rated at the event.
  value?: number
  notes?: string
  descriptors: string[]
  favorite: boolean
  // Blind tastings: when the bottle was revealed. Absent for regular ones.
  revealedAt?: number
  // The taster was the host and knew this round's bottles before finishing.
  notFullyBlind?: boolean
  // Dual Experience events: which group the taster was in. `format` is
  // still what they experienced ('regular' for guided, 'blind' for blind).
  experience?: 'guided' | 'blind'
  savedAt: number
}

export interface UserDoc {
  username?: string
  greetingMode?: string
  greetingName?: string
  updatedAt?: number
  bottles: Bottle[]
  pours: Pour[]
  memories: Memory[]
  infinityBottles: InfinityBottle[]
  customLibrary: CustomLibraryEntry[]
  people: PourPerson[]
  // Saved event tastings (see SavedTasting). Absent on docs saved before
  // this existed.
  tastings?: SavedTasting[]
  // Event graduation summaries (features/party/graduation.ts), one per
  // party. Absent on docs saved before this existed.
  graduations?: EventGraduation[]
}

export interface UsernameRecord {
  uid: string
  username: string
}

// --- Privacy ------------------------------------------------------------
// "Do not make collections public automatically" — every new account gets
// DEFAULT_PRIVACY_SETTINGS below, the most private option in each category.
export type ProfileVisibility = 'friends' | 'fip-users'
export type CollectionVisibility = 'private' | 'friends' | 'fip-users'
export type PourStoryVisibility = 'private' | 'friends' | 'selected-friends'
export type WishListVisibility = 'private' | 'friends'

export interface PrivacySettings {
  profileVisibility: ProfileVisibility
  collectionVisibility: CollectionVisibility
  pourStoryDefault: PourStoryVisibility
  wishListVisibility: WishListVisibility
}

export const DEFAULT_PRIVACY_SETTINGS: PrivacySettings = {
  profileVisibility: 'friends',
  collectionVisibility: 'private',
  pourStoryDefault: 'private',
  wishListVisibility: 'private',
}

export interface Profile {
  // Optional, not just in theory: confirmed in production that a real
  // profiles/{uid} document can exist with only displayName/bio/location
  // set and no username at all, e.g. from an Edit Profile save that never
  // went through the separate username-claim flow (see profile.ts
  // ensureSearchableProfile for how that gets backfilled).
  username?: string
  displayName?: string
  bio?: string
  location?: string
  photoURL?: string
  // Storage object path behind photoURL — see Memory.photoStoragePath for why.
  photoStoragePath?: string
  // Lowercase mirrors of username/displayName, kept in sync on every
  // profile write — Firestore only supports prefix-range queries on a
  // literal field value, so search (see data/repositories/profile.ts
  // searchProfiles) reads these instead of doing this normalization at
  // query time. profiles/{uid} is already public-read (see
  // firestore.rules); these add no new exposure since username/
  // displayName are already public fields on the same doc.
  normalizedUsername?: string
  normalizedDisplayName?: string
  // Snapshot of the owner's own Whiskey Identity card (see
  // features/profile/identity.ts getWhiskeyIdentity), written whenever
  // they view their own Profile page — lets a friend's profile view show
  // "if shared" identity without ever reading the owner's private
  // bottles/pours. Never fabricated: identical to what the owner sees.
  whiskeyIdentityTags?: string[]
  whiskeyIdentityDescription?: string
  privacy?: PrivacySettings
}

export interface Follow {
  followerUid: string
  followerUsername: string
  followingUid: string
  followingUsername: string
  createdAt: number
}

export interface Reaction {
  ownerUid: string
  bottleId: string
  reactorUid: string
  reactorUsername: string
  emoji: string
  createdAt: number
}

export interface FaceoffVote {
  pairKey: string
  aName: string
  bName: string
  winner: string
  voterUid: string
  voterUsername: string
}

export interface SharedBottlePhoto {
  name: string
  distillery?: string
  imageUrl: string
  submittedBy: string
  submittedAt: number
}

// Blind Room — remote blind whiskey tastings. Lives in its own top-level
// Firestore collections (blindRooms/blindRoomCodes/blindRoomSecrets), never
// inside the per-user users/{uid} doc, since a room is shared across
// multiple users' accounts. See firestore.rules for the access boundary —
// BlindSecretPour in particular must never be readable by a non-host
// participant before reveal (Milestone 3+); Milestone 1 only creates and
// stores it, it doesn't yet unlock participant reads.
// 'solo' is a single-taster session — same hide/taste/score/rank/reveal
// pipeline, just skipping the lobby/invite/ready-up steps that only make
// sense with other participants (see createBlindRoom in blindRoom.ts).
export type BlindSessionType = 'solo' | 'live' | 'challenge'
export type BlindKnowledgeMode = 'single' | 'double'
export type BlindRoomState =
  | 'draft'
  | 'lobby'
  | 'active'
  | 'awaiting_final_rank'
  | 'awaiting_reveal'
  | 'revealed'
  | 'completed'
  | 'cancelled'
export type BlindParticipantStatus = 'invited' | 'joined' | 'ready' | 'tasting' | 'completed' | 'revealed'

export interface BlindRoom {
  id: string
  code: string
  name: string
  hostUid: string
  hostUsername: string
  sessionType: BlindSessionType
  knowledgeMode: BlindKnowledgeMode
  pourCount: number
  // Bottle NAMES only (Single Blind mode only), stored in a shuffled order
  // that carries no relationship to the hidden A/B/C/... mapping — knowing
  // the lineup is not knowing which pour is which.
  knownLineup?: string[]
  state: BlindRoomState
  deadline?: number
  createdAt: number
  startedAt?: number
  revealedAt?: number
  completedAt?: number
  participantCount: number
}

export interface BlindParticipant {
  uid: string
  username: string
  isHost: boolean
  status: BlindParticipantStatus
  joinedAt: number
  readyAt?: number
  startedTastingAt?: number
  completedAt?: number
}

export type BlindResponseStatus = 'in-progress' | 'locked'

// How much hand-holding the Sommelier gives during a tasting — chosen once
// at the start of each session (see features/blindSommelier), remembered
// locally as the default for next time. Not synced to Firestore: it's a UX
// preference, not journal data.
export type BlindGuidanceLevel = 'guide' | 'casual' | 'minimal'

// Internal mapping of the "after you swallow" answer to something
// comparable across pours — the user's own words (finishImpression) are
// always preserved alongside it; this is never shown back to them verbatim.
export type BlindFinishLength = 'short' | 'medium' | 'long' | 'building'

// One participant's private tasting notes for a single pour — stored under
// blindRooms/{roomId}/participants/{uid}/responses/{pourLabel}, readable
// and writable only by the owning participant (see firestore.rules). Not
// even the host can read another participant's responses before reveal —
// this is the "other participants' answers remain hidden" requirement.
// Kept intentionally light (reaction + a few tapped, structured answers +
// an optional overall FIP score, matching Quick Pour's pace) rather than
// the full 6-step wizard breakdown — blind tasting with friends should stay
// fast, per the app's "enhance the pour, never interrupt it" north star.
// noseNotes/palateNotes/finishNotes are legacy free-text fields from before
// the guided Sommelier flow (see BlindTastingPage) — kept for old locked
// responses that still have them, no longer written by new tastings.
export interface BlindTastingResponse {
  pourLabel: string
  reaction?: string
  noseNotes?: string
  palateNotes?: string
  finishNotes?: string
  complexityNotes?: string
  noseTags?: string[]
  palateTags?: string[]
  finishTags?: string[]
  complexityTags?: string[]
  noseBroad?: string
  noseDetail?: string
  likedCharacteristic?: string
  finishImpression?: string
  finishLength?: BlindFinishLength
  proofGuess?: number
  ageGuess?: string
  typeGuess?: string
  distilleryGuess?: string
  fipScore?: number
  notes?: string
  status: BlindResponseStatus
  updatedAt: number
  lockedAt?: number
}

// One head-to-head preference call made mid-tasting — "which would you
// rather pour another glass of?" — stored under
// blindRooms/{roomId}/participants/{uid}/comparisons/{comparisonId}, same
// self-only-until-reveal access pattern as responses/ranking (see
// firestore.rules). For a flight of N pours, tastings record a running
// N-1 comparison chain (each new pour compared against the current
// favorite) rather than every possible pair, so this never turns into an
// interrogation.
export type BlindComparisonReason =
  | 'better-smell'
  | 'better-flavor'
  | 'better-finish'
  | 'less-heat'
  | 'more-flavor'
  | 'better-balance'
  | 'simply-enjoyed-more'

export interface BlindComparison {
  id: string
  pairLabels: [string, string]
  winnerLabel: string
  reason?: BlindComparisonReason
  updatedAt: number
}

// A participant's private, ranked preference across every pour in the
// room — stored under blindRooms/{roomId}/participants/{uid}/ranking/final,
// same self-only-until-locked, hidden-until-reveal access pattern as
// BlindTastingResponse (see firestore.rules). `order` lists pour labels
// from most- to least-favorite; only ever meaningful once its length
// matches the room's pourCount, i.e. once it's locked.
export type BlindRankingStatus = 'in-progress' | 'locked'

export interface BlindFinalRanking {
  order: string[]
  status: BlindRankingStatus
  updatedAt: number
  lockedAt?: number
}

// The actual hidden bottle identity behind each pour label. Stored under
// blindRoomSecrets/{roomId} — readable/writable by the host at any time,
// and readable (never writable) by any participant once the host reveals
// (room.state === 'revealed'; see firestore.rules). `label` is a free
// string (not a hardcoded A-F union) so future flight formats aren't
// blocked by this type.
export interface BlindSecretPour {
  label: string
  bottleId: string
  bottleName: string
  distillery?: string
  imageUrl?: string
  proof?: number
}

export interface BlindRoomSecrets {
  roomId: string
  pours: BlindSecretPour[]
}

export interface BlindRoomCode {
  roomId: string
  createdAt: number
}

// ---------------------------------------------------------------------------
// Friends / social — "share the pour, not your whole life." Deliberately not
// a feed: every collection below exists to back a specific, meaningful
// interaction (a request, a tagged pour, a recommendation), never a
// scrollable timeline of everything a user does. See
// data/repositories/{relationships,sharedMoments,recommendations,
// notifications,sharedCollections}.ts.

// A friendship is mutual and symmetric — one doc per pair, keyed by sorted
// uids (relationships/{uidA}_{uidB}, uidA < uidB), covering both terminal
// states a pair of users can be in. Everything in between ("none",
// "outgoing_pending", "incoming_pending") is derived from the ABSENCE of a
// relationship doc plus whichever FriendRequest exists, never stored here.
// Blocking is directional in effect even though the doc is shared: whichever
// uid is NOT `requestedBy` is the one being blocked from interacting with
// the blocker, never the other way around.
export type RelationshipStatus = 'friends' | 'blocked'

export interface Relationship {
  id: string
  userIds: [string, string]
  status: RelationshipStatus
  requestedBy: string
  createdAt: number
  updatedAt: number
}

export type FriendRequestStatus = 'pending' | 'accepted' | 'declined' | 'cancelled'

// friendRequests/{senderId}_{receiverId} — direction is part of the doc id,
// unlike Relationship. Sender fields are a display snapshot (see
// profiles/{uid}, already public) so the receiver's request card never
// needs a second read.
export interface FriendRequest {
  id: string
  senderId: string
  senderUsername: string
  senderDisplayName?: string
  senderPhotoURL?: string
  receiverId: string
  status: FriendRequestStatus
  createdAt: number
  updatedAt: number
}

// A tasting moment shared with specific tagged friends — created when a Pour
// Story names real FIP friends (Pour.sharedWithUids), not a general "friends
// can browse my pours" feed. `snapshot` exists because Pour docs live inside
// the owner's private users/{uid} doc (see firestore.rules) which a
// participant can never read directly; this is the same "store a viewer-safe
// snapshot at write time" pattern blindRoomSecrets already uses for hidden
// bottle identities. Tagging never transfers ownership — a participant can
// react/comment/add their own note (see sharedMoments/{id}/participantNotes)
// but the story itself always belongs to `ownerId`.
export interface SharedMomentSnapshot {
  bottleName: string
  distillery?: string
  bottleImageUrl?: string
  rating?: number
  occasion?: string
  memory?: string
  date: string
}

export interface SharedMoment {
  id: string
  storyId: string
  ownerId: string
  ownerUsername: string
  ownerDisplayName?: string
  ownerPhotoURL?: string
  participantIds: string[]
  acceptedParticipantIds: string[]
  snapshot: SharedMomentSnapshot
  createdAt: number
}

export interface SharedMomentParticipantNote {
  uid: string
  note: string
  updatedAt: number
}

export type StoryReactionType = 'cheers' | 'great-pour' | 'need-to-try' | 'good-notes'

// storyReactions/{sharedMomentId}_{uid} — one reaction per person per
// story; reacting again with a different type just overwrites this same
// doc rather than stacking. No public like *counts* are surfaced as a
// metric — see features/friends/reactions.ts.
export interface StoryReaction {
  id: string
  sharedMomentId: string
  uid: string
  type: StoryReactionType
  createdAt: number
}

export interface StoryComment {
  id: string
  sharedMomentId: string
  authorId: string
  authorUsername: string
  authorDisplayName?: string
  authorPhotoURL?: string
  text: string
  createdAt: number
}

export type RecommendationStatus = 'pending' | 'added-to-wishlist' | 'dismissed'

// A bottle recommendation is also a snapshot, for the same reason as
// SharedMomentSnapshot — bottleId only resolves inside the sender's own
// private collection, so the recipient needs display fields copied at
// send time, not a live reference.
export interface Recommendation {
  id: string
  senderId: string
  senderUsername: string
  senderDisplayName?: string
  senderPhotoURL?: string
  recipientId: string
  bottleName: string
  bottleDistillery?: string
  bottleImageUrl?: string
  message?: string
  status: RecommendationStatus
  createdAt: number
}

export type NotificationType =
  | 'friend-request-received'
  | 'friend-request-accepted'
  | 'tagged-in-pour'
  | 'bottle-recommended'
  | 'story-reaction'
  | 'story-comment'

// Named AppNotification (not Notification) to avoid colliding with the DOM
// global. `refId` is the id of whatever this points to (a FriendRequest,
// SharedMoment, or Recommendation), so a tap can route straight to it.
export interface AppNotification {
  id: string
  recipientId: string
  type: NotificationType
  actorId: string
  actorUsername: string
  actorDisplayName?: string
  actorPhotoURL?: string
  refId: string
  // The bottle the notification is actually about, where one exists (every
  // type except friend-request-received/accepted) — set at each
  // createNotification call site from data already in scope there (see
  // shareStoryOnSave.ts, ReactionBar.tsx, CommentsList.tsx,
  // RecommendToFriendModal.tsx, RecommendBottleModal.tsx). Optional and
  // additive: older notification docs written before this field existed
  // just render without a bottle line, never break.
  refBottleName?: string
  read: boolean
  createdAt: number
}

// A lightweight summary of ONLY the bottles/wishlist items the owner's own
// privacy settings currently allow friends (or all FIP users) to see —
// synced from their real collection (see
// data/repositories/sharedCollections.ts buildSharedCollectionProjection),
// never computed live from another user's private users/{uid} doc, which
// no one but its owner can ever read. Backs "Bottles We Both Own," a
// friend's shared bottles, and their Wish List when they've allowed it.
export interface SharedBottleSummary {
  id: string
  name: string
  distillery?: string
  imageUrl?: string
  status: BottleStatus
  // Deliberately limited to fields that describe the BOTTLE, not the
  // owner — "share the pour, not your whole life" (see the friends/social
  // rules comment in firestore.rules). Purchase price, store, purchase
  // date, personal notes, quantity/fill level are never projected here,
  // no matter what privacy settings allow — sharing "I own this bottle"
  // doesn't imply sharing what it cost or where you keep it.
  type?: string
  region?: string
  proof?: number
  ageStatement?: string
  // The owner's own opinion of THIS bottle — separate from the bottle
  // facts above, and gated by a stricter, separate privacy setting
  // (pourStoryDefault === 'friends', not just collectionVisibility — see
  // buildFriendBottleTake in data/repositories/sharedCollections.ts).
  // Undefined whenever that setting isn't 'friends', regardless of
  // whether the bottle itself is visible.
  take?: FriendBottleTake
}

// The owner's own aggregate take on one bottle, computed from their own
// Pours at write time (data/repositories/sharedCollections.ts) — never a
// live read of another user's private data. See FriendBottleQuickView.tsx.
export interface FriendBottleTake {
  // FIP total from the owner's most recent pour of this bottle, or the
  // bottle's own settled rating if they haven't logged a pour of it yet.
  score?: number
  // Mean of every real pour rating for this bottle — only meaningful (and
  // only ever set) once there are 2+ pours to average.
  averageScore?: number
  // The most recent pour's memory (fallback: notes), trimmed — the same
  // kind of excerpt a SharedMoment already carries when explicitly tagged,
  // just surfaced here for every pour of this bottle rather than one.
  latestTake?: string
  buyAgain?: BottleBuyAgain
  wouldReplace?: WouldReplace
  // Structured tasting notes, weighted by repetition-across-pours and
  // recency, then ranked — see data/bottleTastingSummary.ts. Nose/palate
  // come from Pour.fip's real chip-selected vocabulary; finish is matched
  // against a fixed descriptor list within the owner's own free-text
  // finishNotes (still their real words, never invented). Undefined —
  // never an empty array — whenever a category has no real data.
  noseNotes?: string[]
  palateNotes?: string[]
  finishNotes?: string[]
  // The same notes above, combined and re-ranked into one list (~4-6) for
  // the compact "Top Notes" row.
  topNotes?: string[]
  // A real, computed frequency shift for one nose/palate term between the
  // most recent 3 pours and everything before — the raw signal a "bottle
  // evolution" insight is phrased from (see
  // features/friends/describeFriendTake.ts). Deliberately not a
  // pre-written sentence: the owner's client can't know the viewer's
  // relationship framing, so phrasing happens at view time instead.
  evolvingTerm?: string
  pourCount: number
  lastPourDate?: string
}

export interface SharedCollection {
  uid: string
  bottles: SharedBottleSummary[]
  wishlist: SharedBottleSummary[]
  updatedAt: number
}
