/** Where a post can go out by itself. Four places let anybody's own computer post for free. TikTok, Instagram, YouTube and the rest want an approved company app, and Buffer has one: with a key of the owner's own free account, posts go there too. */
export type WayKind = 'discord' | 'bluesky' | 'telegram' | 'mastodon' | 'buffer';
export interface Way { id: string; kind: WayKind; name: string; where: string; /** Empty: for every project. */ projectId: string; /** Posts that a repeated task writes go out without being asked about. Only the owner can switch this on. */ auto: boolean; /** Why it cannot be used just now. */ bad: string; last: number; data: Record<string, any>; created: number }
/** How the sending of one post is going. `unsure`: it may be out already, so it is never sent twice by itself. `told`: the owner was reminded, because this place has no door for programs. `handed`: Buffer has it and puts it out at its time, also when this computer is off; `at` is when to ask how it went. */
export interface Going { state: 'sending' | 'again' | 'failed' | 'late' | 'unsure' | 'told' | 'handed'; at: number; why: string; tries: number; key: string; /** Its name at Buffer, and the place it went through. */ ref?: string; way?: string; /** How much of the film is up, 0 to 1. */ part?: number }
export interface Ask { id: string; label: string; hint: string; secret?: boolean; wide?: boolean }
export interface WayInfo { id: WayKind; name: string; about: string; page: string; button: string; steps: string[]; asks: Ask[]; docs: string; most: { text: number; pics: number; pic: number; film: number } }
const MB = 1e6;
export const WAYS: WayInfo[] = [
  { id: 'buffer', name: 'TikTok, Instagram, YouTube', about: 'One key for all of them, and for Facebook, Threads, X, LinkedIn and Pinterest. It goes through Buffer, a posting service. Its free plan takes three channels.', page: 'https://publish.buffer.com/settings/api', button: 'Open Buffer', docs: 'https://developers.buffer.com/guides/posts-and-scheduling.html', most: { text: 1e5, pics: 10, pic: 40 * 1048576, film: 1073741824 },
    steps: ['Make a free account at Buffer and connect your TikTok, Instagram and YouTube there. Instagram has to be a professional account, which is free to switch on in Instagram.', 'In Buffer, open Settings, then API, and make a new key. Tick posts, account, assets and engagements, so the studio can post and show you the comments.', 'Copy the key and paste it here. All your channels show up at once.'], asks: [{ id: 'secret', label: 'Buffer key', hint: 'The long one you just copied', secret: true, wide: true }] },
  { id: 'discord', name: 'Discord', about: 'Straight into a channel of your server.', page: 'https://support.discord.com/hc/en-us/articles/228383668-Intro-to-Webhooks', button: 'Show me how', docs: 'https://docs.discord.com/developers/resources/webhook', most: { text: 2000, pics: 10, pic: 20 * MB, film: 20 * MB },
    steps: ['On your server, open Server Settings, then Integrations, then Webhooks.', 'Press New Webhook and choose the channel. Its name and picture are what people will see.', 'Press Copy Webhook URL and paste it here.'], asks: [{ id: 'secret', label: 'Webhook URL', hint: 'https://discord.com/api/webhooks/...', secret: true, wide: true }] },
  { id: 'bluesky', name: 'Bluesky', about: 'Your own account, with an app password you can take back at any time.', page: 'https://bsky.app/settings/app-passwords', button: 'Open app passwords', docs: 'https://docs.bsky.app/docs/advanced-guides/posts', most: { text: 300, pics: 4, pic: 1 * MB, film: 100 * MB },
    steps: ['Press Add App Password on that page and call it Studio.', 'Copy the four groups of letters. Your real password is never needed here.'], asks: [{ id: 'who', label: 'Your handle', hint: 'name.bsky.social' }, { id: 'secret', label: 'App password', hint: 'xxxx-xxxx-xxxx-xxxx', secret: true }] },
  { id: 'telegram', name: 'Telegram', about: 'A channel or a group of yours, through a bot that is only yours.', page: 'https://t.me/BotFather', button: 'Open BotFather', docs: 'https://core.telegram.org/bots/api', most: { text: 4096, pics: 1, pic: 10 * MB, film: 50 * MB },
    steps: ['Write /newbot to BotFather, choose a name, and copy the token.', 'Add the bot to your channel as an administrator who may post.'], asks: [{ id: 'who', label: 'Channel', hint: '@yourchannel', wide: true }, { id: 'secret', label: 'Bot token', hint: '123456789:AA...', secret: true, wide: true }] },
  { id: 'mastodon', name: 'Mastodon', about: 'Your own account on any server. Many game makers are on mastodon.gamedev.place.', page: '', button: 'Open its settings', docs: 'https://docs.joinmastodon.org/methods/statuses/', most: { text: 500, pics: 4, pic: 16 * MB, film: 99 * MB },
    steps: ['On your server, open Preferences, then Development, then New application.', 'Call it Studio, tick write:statuses, write:media and profile, and save.', 'Open it again and copy "Your access token".'], asks: [{ id: 'who', label: 'Server', hint: 'mastodon.gamedev.place', wide: true }, { id: 'secret', label: 'Access token', hint: 'The long one, the last of the three', secret: true, wide: true }] },
];
export const wayInfo = (k: string) => WAYS.find((w) => w.id === k);
/** What lies behind a Buffer channel. YouTube takes both kinds of film, and which one it is depends on the film. */
export const SITES: Record<string, { name: string; to: string[] }> = {
  tiktok: { name: 'TikTok', to: ['tiktok'] }, instagram: { name: 'Instagram', to: ['reels'] }, youtube: { name: 'YouTube', to: ['shorts', 'youtube'] }, facebook: { name: 'Facebook', to: ['facebook'] }, threads: { name: 'Threads', to: ['threads'] }, twitter: { name: 'X', to: ['x'] }, bluesky: { name: 'Bluesky', to: ['bluesky'] }, mastodon: { name: 'Mastodon', to: ['mastodon'] }, linkedin: { name: 'LinkedIn', to: ['linkedin'] }, pinterest: { name: 'Pinterest', to: ['pinterest'] },
};
export const serves = (w: { kind: string; data?: any }): string[] => (w.kind === 'buffer' ? SITES[w.data?.service]?.to || [] : [w.kind]);
/** The site people see it on, not the road it takes. */
export const siteOf = (w: { kind: string; data?: any }) => (w.kind === 'buffer' ? SITES[w.data?.service]?.name || 'Buffer' : wayInfo(w.kind)?.name || w.kind);
/** The one for this project first, then the one for all of them. A straight road is taken before the one through Buffer. */
export function wayFor(l: Way[] | undefined, channel: string, projectId: string): Way | null { const m = (l || []).filter((w) => serves(w).includes(channel)), best = (x: Way[]) => x.find((w) => w.kind !== 'buffer') || x[0]; return best(m.filter((w) => w.projectId && w.projectId === projectId)) || best(m.filter((w) => !w.projectId)) || null; }
/** What has to be connected so that a channel can be reached at all. */
export const roadTo = (channel: string): WayInfo | undefined => wayInfo(channel) || (Object.values(SITES).some((s) => s.to.includes(channel)) ? wayInfo('buffer') : undefined);
/** Buffer keeps this many waiting for each channel on its free plan. */
export const QUEUE = 10;
/** Where the owner presses the button, and why. */
export const NOT: { id: string; name: string; why: string; link: string }[] = [
  { id: 'devforum', name: 'Roblox and DevForum', why: 'They have no way in for programs. The studio reminds you and has everything ready.', link: 'https://create.roblox.com/docs/production/promotion' },
];
export const LATE = 2 * 36e5, NOON = '12:00';
/** The account a post goes through: the one it names, or else the one that serves its game. */
export const wayOf = (l: Way[] | undefined, p: { channel: string; projectId: string; way?: string }): Way | null => (p.way ? (l || []).find((w) => w.id === p.way && serves(w).includes(p.channel)) || null : wayFor(l, p.channel, p.projectId));
