"""Opens fcwxth.com like a visitor. Called by workflows/watch.yml.
Prints two words: is the site up (up/down), is the briefing recent (fresh/old/unknown)."""
import datetime, json, sys, time, urllib.request

SITE = "https://fcwxth.com/"
# page -> words that must be in it, so an error page or a blank page counts as down
PAGES = {"": ("Franklin County Weather", "assets/site.js"), "radar.html": ("Storm Shepherd Radar", "assets/radar.js"),
         "assets/site.js": (), "assets/radar.js": (), "assets/data.js": ()}
MAX_AGE_HOURS = 13          # briefings come at 3 AM and 3 PM, so 13 h means one never arrived


def get(path):
    req = urllib.request.Request(f"{SITE}{path}?w={int(time.time())}", headers={"User-Agent": "site-watch/1.0", "Cache-Control": "no-cache"})
    with urllib.request.urlopen(req, timeout=20) as r:      # a bad or expired padlock raises here
        return r.read().decode("utf-8")


def try_get(path):
    try:
        return get(path)
    except Exception as e:
        print(f"{path or 'home page'}: {type(e).__name__}: {e}", file=sys.stderr)


def site_up():
    ok = True
    for path, words in PAGES.items():
        text = try_get(path)
        if text is None or not text.strip() or any(w not in text for w in words):
            print(f"problem with {path or 'home page'}", file=sys.stderr)
            ok = False
    return ok


def briefing(now=None):
    text = try_get("assets/briefing/latest.json")
    if text is None:
        return "unknown"
    try:
        made = datetime.datetime.fromisoformat(json.loads(text)["made"])
        age = ((now or datetime.datetime.now(datetime.timezone.utc)) - made).total_seconds() / 3600
    except Exception as e:
        print(f"briefing file is damaged: {e}", file=sys.stderr)
        return "old"
    print(f"briefing is {age:.1f} hours old", file=sys.stderr)
    return "fresh" if age <= MAX_AGE_HOURS else "old"


if __name__ == "__main__":
    print("up" if site_up() else "down", briefing())
