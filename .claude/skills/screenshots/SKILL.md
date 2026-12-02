---
name: screenshots
description: Capture screenshots of the banking web app for visual review and before and after states. Use whenever you need to see, check, or show the UI, at phone or desktop size, in dark or light mode.
---

# Screenshots

Use `pnpm shot` for every screenshot of the web app.
Do not use the T3 preview tools. Do not ask the user to open a dev server.

## Capture

```sh
pnpm shot '/?view=transactions&p=all' --before origin/main
```

- The command starts its own Vite server on a free port and stops it at the end. You do not need `pnpm dev`.
- `--before <ref>` also captures the ref from a temporary checkout under `/tmp`. The command removes the checkout at the end.
- The command prints one PNG path for each capture. The default directory is `~/.t3/userdata/attachments/<branch>`.
- The file name is `<path>-<size>-[before|after]-<theme>.png`.
- With two or more captures, the last line is `sheet: <path>`. The sheet shows all captures side by side, scaled down, in one image.
- The command waits for the network and the fonts. Do not add fixed sleeps.
- A step fails after 60 seconds. A failed click prints the clickable elements on the page. Use one of them as the selector and run the command again.

| Option                       | Effect                                                                           |
| ---------------------------- | -------------------------------------------------------------------------------- |
| `--theme dark\|light\|both`  | Color scheme. The default is `both`.                                             |
| `--size phone\|desktop\|WxH` | Viewport. `phone` is 375×812 with touch, and the default. `desktop` is 1440×900. |
| `--click <selector>`         | Click a visible element. Repeat it for more steps.                               |
| `--modifier <key>`           | Hold `Meta`, `Control`, `Alt` or `Shift` during the last click.                  |
| `--fill <selector>=><text>`  | Fill a field after the clicks. Repeat it for more fields.                        |
| `--type <text>`              | Type into the focused element after the fills. `\n` presses Enter.               |
| `--scroll <selector>=><px>`  | Scroll an element down by the pixels. Use `html` for the page.                   |
| `--wait <selector>`          | Wait for a visible element.                                                      |
| `--hover <selector>`         | Hover a visible element after the wait. Use `--size desktop`.                    |
| `--element <selector>`       | Capture one element.                                                             |
| `--full`                     | Capture the full page.                                                           |
| `--out <dir>`                | Output directory.                                                                |
| `--mock <path>=><json>`      | Answer requests to the path with the JSON. Repeat it for more paths.             |

Use `--mock` to show a state that needs the bank, such as a running refresh. Never press Refresh in a capture without a mock for `/api/refresh/start`.

Use Playwright selectors: CSS, `text=Categories`, or `role=button[name="Categories"]`.

## Check before you show the images

Do these checks on the sheet before you ask for approval. Each item comes from an earlier correction.

- Use the shadcn/ui components in `src/web/app/ui/` for each control.
- Remove text that repeats a label, a title or a value that the screen already shows.
- Write the correct singular or plural. Do not write `(s)`.
- Compare the padding, the row heights and the control sizes at 375 px with the controls next to them.
- Test again each behavior that the change must keep, such as virtualization, scrolling and search.

## Show the images

- Read the sheet. Read one capture only when the sheet is too small to show a detail.
- Compare the before and after images before you report a match.
- Embed the sheet in your reply in the T3 thread with its absolute path. Embed a single capture only to show a detail.
- Never upload a screenshot to GitHub, a PR, or any other service. The repository is public, and each screenshot shows real transactions.
