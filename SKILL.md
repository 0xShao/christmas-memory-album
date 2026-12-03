---
name: christmas-memory-album
description: Create or customize an interactive Christmas-tree photo album for a year of memories. Use for web albums where stars reveal photos with fireworks, hand gestures scatter or gather them, or visitors choose Christmas music. Use the bundled React/Vite starter for creation and update existing compatible albums in place.
---

# Christmas Memory Album

Use `assets/frontend-template/` as the working starter for a new album. Copy it into the requested workspace, leaving the skill assets intact. Keep an existing album’s images and behavior unless the user asks to replace them.

- Use `public/photos/default.jpg` as the fallback for any star without an assigned photo. For individually assigned, shareable photos, put `01.jpg` through `32.jpg` (or the equivalent PNG, WebP, AVIF, or JPEG files) in `src/assets/photos/`. Use one file per number and put the tree-top photo in slot 01. Use the order the user supplies or verify it with them if it matters and is unclear. Convert unsupported formats such as HEIC to a browser-compatible format without changing the original attachment. Do not copy unrelated media or the included example into a shared build when the user provides a different fallback.
- Keep the photo card open when “点亮下一颗” advances to the next numbered star. Slot 32 wraps to 01 and re-opening a star does not increase the unique-open count. Keep pointer and touch controls, the reduced-motion path, and user-initiated music playback functional.
- Keep `public/models/gesture_recognizer.task` and its license when packaging gesture support. Camera access is optional and starts only when the visitor enables it. Preserve manual scatter and regroup controls. For the original recordings, keep the official players and their links as the source.
- “替换照片” stores one slot’s replacement in the current browser. Use bundled photos when the change should be visible to other viewers. Treat packaging, deploying, and making photos public as separate actions.

Run `npm ci`, `npm run build`, and `npm run lint` in the working copy when the dependencies are available. In the browser, verify the paths affected by your changes, such as manual or camera transitions, continued browsing in the same photo card, or switching between local and original music.
