/** Where a post can go out by itself. Four places let anybody's own computer post for free; the others want an approved company app or money for each post, so there the studio fills everything in and the owner presses the last button. */
export type WayKind = 'discord' | 'bluesky' | 'telegram' | 'mastodon';
export interface Way { id: string; kind: WayKind; name: string; where: string; /** Empty: for every project. */ projectId: string; /** Posts that a repeated task writes go out without being asked about. Only the owner can switch this on. */ auto: boolean; /** Why it cannot be used just now. */ bad: string; last: number; data: Record<string, any>; created: number }
/** How the sending of one post is going. `unsure`: it may be out already, so it is never sent twice by itself. `told`: the owner was reminded, because this place has no door for programs. */
export interface Going { state: 'sending' | 'again' | 'failed' | 'late' | 'unsure' | 'told'; at: number; why: string; tries: number; key: string }
export interface Ask { id: string; label: string; hint: string; secret?: boolean; wide?: boolean }
export interface WayInfo { id: WayKind; name: string; about: string; page: string; button: string; steps: string[]; asks: Ask[]; docs: string; most: { text: number; pics: number; pic: number; film: number } }
const MB = 1e6;
export const WAYS: WayInfo[] = [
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
/** Why the studio does not press the button itself elsewhere, from their own pages. */
export const NOT: { id: string; name: string; why: string; link: string }[] = [
  { id: 'youtube', name: 'YouTube and Shorts', why: 'Films uploaded by an app Google has not checked stay private. The studio opens the upload page at the right time with title and text ready to paste.', link: 'https://developers.google.com/youtube/v3/docs/videos/insert' },
  { id: 'tiktok', name: 'TikTok', why: 'Posts from an app TikTok has not checked are seen by nobody but you.', link: 'https://developers.tiktok.com/doc/content-posting-api-get-started' },
  { id: 'x', name: 'X', why: 'X takes money for every post a program makes, 1.5 cents, or 20 cents with a link in it. Its own page is free, and the words are filled in for you.', link: 'https://docs.x.com/x-api/getting-started/pricing' },
  { id: 'devforum', name: 'Roblox and DevForum', why: 'Here you press the button. The studio reminds you and has everything ready.', link: 'https://create.roblox.com/docs/production/promotion' },
];
export const LATE = 2 * 36e5, NOON = '12:00';
