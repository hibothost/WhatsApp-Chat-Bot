---
name: Playwright browser runtime
description: Environment-specific browser selection for Python Playwright applications.
---

Python Playwright packages may be installed without the matching bundled browser binary. Prefer an explicit `PLAYWRIGHT_BROWSER_EXECUTABLE` override and fall back to a system `chromium` executable when available.

**Why:** The first bot startup failed because Playwright tried to launch a missing headless-shell binary even though Chromium was available through the environment.

**How to apply:** For future Python browser automation, install the system Chromium dependency when needed and make the executable path configurable rather than assuming `playwright install` has been run.