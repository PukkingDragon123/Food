/** The studio's own skills. The description is the only part that travels with a request while a skill is on, so it is one plain sentence. Numbers were read on create.roblox.com/docs on 27 December 2026. */
export interface Shipped { id: string; description: string; body: string }
const D = 'https://create.roblox.com/docs/', src = (...p: string[]) => `\n\nCheck here when a number matters:\n${p.map((x) => `- ${D}${x}`).join('\n')}`;
export const SKILLSET: Shipped[] = [
  { id: 'roblox-living-ui', description: 'Use when building or restyling Roblox screens, buttons, shops or menus, so they feel handmade, move well and work on phones.', body: `# Roblox UI that feels alive

Look at the screens the game already has first and keep their colours, fonts and corners.

1. Surface. Use picture frames, not flat rectangles: ImageLabel or ImageButton with ScaleType Slice, so corners stay sharp at any size. Add UIStroke and UIPadding. Keep it matte. No glossy gradients.
2. Size. Use Scale for position and size. Add UIAspectRatioConstraint to icons and cards, and UISizeConstraint or UITextSizeConstraint so nothing is tiny on a phone or huge on a television. Keep clear of the thumbstick and jump button.
3. Movement. TweenService with short TweenInfo. Hover 0.12 s to scale 1.04, press 0.06 s to 0.95, let go 0.2 s with EasingStyle.Back. Tween a UIScale inside the button, not its Size, so the layout beside it stays still. Cancel the running tween before a new one.
4. Opening. The panel arrives in 0.25 s, then its items 0.03 s apart, 8 at most. Closing takes half as long.
5. Sound. One soft sound for hover, one for press, one for a refusal. Vary PlaybackSpeed by about 5 percent. Never more than one at the same moment.
6. Input. Use Activated, which covers mouse, touch and gamepad. Show hover only for a mouse. Set selection order for a gamepad.
7. Numbers count up to their new value, and only the changed one moves.

Before you say it is done: look at it on a phone, a tablet and a wide screen in the Device Emulator, with long names, with zero items and with a hundred.${src('ui/9-slice', 'ui/size-modifiers', 'ui/animation')}` },
  { id: 'roblox-cutscene', description: 'Use when making a Roblox cutscene, intro or camera moment, especially a funny one, with beats, timing and a skip button.', body: `# Cutscenes that land

Write the beats first, one line each: what we see, for how long, what is heard, what is the joke. Show that list before you build.

1. Timing. Set up, hold, turn. Hold still for 0.4 to 0.8 s before the funny thing, and cut right after it. A reaction shot is worth more than a second gag. Under 20 seconds in all.
2. Camera. On the client set CurrentCamera.CameraType to Scriptable, then move CFrame and FieldOfView. Put named parts in a folder as camera points, so the owner can move them in Studio. Hard cuts for jokes, slow moves for wonder. Never move and zoom fast at the same time.
3. Actors. Play animations on the Animator. Anchor the root part of any figure that should not walk away. Turn heads before bodies.
4. Sound. A room tone under everything, one clear sound for each beat, and silence just before the joke.
5. Control. Stop the player's movement while it plays and hide the interface. Keep a skip button in reach of a thumb, and also on a gamepad button.
6. Ending. One function puts everything back: camera type, field of view, movement, interface, tweens, connections. Skip, death and leaving all call that same function, and calling it twice does no harm.
7. Streaming. With StreamingEnabled the place may not be loaded. Call RequestStreamAroundAsync for it first, inside pcall.
8. Rewards are given by the server, whether it was watched or skipped.${src('workspace/camera', 'workspace/streaming')}` },
  { id: 'roblox-performance', description: 'Use when a Roblox game stutters, loads slowly, runs badly on phones or uses too much memory.', body: `# Performance pass

Measure first. Change one thing, measure again, and say both numbers. Never guess.

1. Find out which side is slow. MicroProfiler for frames, Developer Console for memory and network, Scene Analysis and stats for drawing.
2. Drawing. Repeat the same MeshPart with the same texture, so copies are drawn together. Fewer see-through layers. Shadows off on small things. Textures only as large as they look: 256 pixels for 5 studs, 512 for 10, 1024 for 20.
3. Physics. Anchor all that never moves. CollisionFidelity Box for small props. CanTouch and CanQuery off where nothing asks.
4. Scripts. No work in PreRender, PreSimulation or Heartbeat that an event could do. Stagger loops over many things. task.wait in place of wait.
5. Memory. Disconnect what you connect. Connections to a Player and its CharacterAdded do not go away by themselves when they leave. Clear tables in PlayerRemoving.
6. Network. Send changes, not whole tables. Use UnreliableRemoteEvent for things that are soon replaced, like a pointing direction.
7. Loading. Keep StreamingEnabled on. Preload only what the first screen shows.

End with a short table: what, before, after. Leave out changes that made no difference, and undo them.${src('performance-optimization/improve', 'art/modeling/texture-specifications')}` },
  { id: 'blender-to-roblox', description: 'Use when making, fixing or exporting a Blender model that goes into Roblox.', body: `# From Blender into Roblox

1. Limits. 20,000 triangles for one mesh. Pictures up to 4096, saved as .png, .jpg, .tga or .bmp. One material for each mesh. One set of UVs inside the square.
2. Shape. Closed, no holes, no zero thickness, normals outside, nothing with more than four corners. Bevel edges a little, because sharp ones look cheap.
3. Size. One stud is 28 cm. Model in metres, apply rotation and scale with Ctrl A, and put the origin where the thing stands or hinges.
4. Bones. Up to 4 for each corner. Bone scale stays 1. One animation for each file.
5. Look. Rough, matte surfaces. Bake light creases into the colour picture lightly. Normal maps in OpenGL style.
6. Export .fbx: selected objects only, FBX Unit Scale, no leaf bones, Path Mode Copy with pictures packed inside. In the Studio importer check Scale Unit.
7. Keep the .blend, with names that say what a thing is. Copies of one thing share one mesh.

Check the exported file with inspect_file before you call it done, and render it from the front, the side and the back.${src('art/modeling/specifications', 'art/modeling/texture-specifications', 'art/modeling/export-requirements')}` },
  { id: 'roblox-sound', description: 'Use when choosing, placing or mixing sound effects, ambience or music in a Roblox game.', body: `# Sound that belongs

1. Make a list first: place, moment, sound, loop or not. Ambience, then things you touch, then rewards, then music. Ask before downloading, and note who made each one and its licence.
2. Files. .mp3, .ogg, .wav or .flac, under 20 MB and 7 minutes, up to 48 kHz. Check length and loop with inspect_file.
3. Placing. New work uses AudioPlayer, joined by a Wire to an AudioEmitter in the world, or to an AudioDeviceOutput for music and interface. If the game already uses Sound objects, stay with those.
4. Distance. A small thing is heard for a few steps, a waterfall for a street. Walk past it and listen.
5. Repeats. Three versions of each footstep and click, or a pitch that varies by about 5 percent. Limit how often one can start.
6. Mix. Groups for music, effects, voices and interface, each with its own slider that is saved. Music steps back when somebody speaks.
7. Silence is part of it. Not every button needs a sound.${src('audio/assets', 'audio/objects')}` },
  { id: 'roblox-playtest', description: 'Use before a Roblox update goes out, or when asked to playtest, to go through the game like a new player and report what breaks.', body: `# Playtest checklist

Say what was really run and what was only read. Never report a test that did not happen.

1. New player. Fresh data, first minute: is it clear what to do, without reading?
2. The loop. Do the main thing five times. Does the reward arrive, is it saved, does it survive leaving and joining?
3. Two players. Use Server & Clients. Trade, race, collide, leave in the middle.
4. Devices. A small phone, a tablet, a gamepad. Every button can be reached and read.
5. Rough hands. Press everything twice, very fast, while falling, while dead, while a menu is open.
6. Bad network. Data store calls fail: nothing is lost and the player is told.
7. Money. Every purchase is given once, also after a rejoin.
8. Output window: no red, no repeated yellow.

Report as a list, worst first: what happened, how to see it again, where in the code. Then ask which ones to fix.${src('studio/testing-modes')}` },
  { id: 'roblox-store-page', description: 'Use when making or judging a Roblox icon, thumbnails, title or description for the store page.', body: `# Store page

1. Icon: 512 by 512. One figure, one feeling, readable at 150 pixels. No small text. Look at it small, next to other icons, before you decide.
2. Thumbnails: 16 to 9, 1920 by 1080, under 3 MB, up to 10. The first shows what you do, not a logo. Then the best place, the funniest moment, what is new.
3. Take them from the real game with its real light. Never show what is not in it.
4. Title: the name first, then two or three words on what it is. Not a row of tags.
5. Description: the first line says what you do in it. Then what is new, then how to reach you. No promises about dates.
6. Make three clearly different directions for a thumbnail, not three small variations, and let the owner choose.
7. Change one thing at a time and give it some days, or you will not know what helped.

Nothing is uploaded without the owner's click.${src('production/publishing/experience-icons', 'production/publishing/thumbnails')}` },
  { id: 'luau-server-security', description: 'Use when writing or reviewing Luau remotes, purchases, data saving or anything a Roblox cheater could abuse.', body: `# Server security

The client can send anything, at any speed, in any order. The server decides, the client only asks.

1. Every OnServerEvent and OnServerInvoke: check the type of each value, then its range, then whether this player may do it now. Refuse NaN with value ~= value, and infinity. Limit the length of strings and tables.
2. Never take prices, damage, rewards or positions from the client. Take a name of a thing and look the rest up on the server.
3. Check distance, cooldown, ownership and being alive on the server.
4. Limit how often each player may call, and clear that table in PlayerRemoving.
5. Do not use InvokeClient for anything the server waits for: a player may never answer.
6. Secrets, drop tables and admin checks stay in ServerScriptService or ServerStorage. Anything in ReplicatedStorage can be read.
7. Purchases: ProcessReceipt gives once, remembers the PurchaseId, and answers PurchaseGranted only after saving.
8. Data stores: pcall every call, UpdateAsync in place of a read and a write, and never save when loading failed.
9. Free models: read every script in them first. No require with a number, no loadstring.

For each problem give the line, how it would be abused in one sentence, and the smallest repair.${src('scripting/security/client-server-boundary', 'scripting/security/defensive-design')}` },
];
