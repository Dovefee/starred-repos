#!/usr/bin/env python3
"""Generate the searchable Markdown catalog of Dovefee's public GitHub stars."""

import json
import os
import re
import urllib.error
import urllib.request
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
OVERRIDES_PATH = ROOT / "scripts" / "overrides.json"
OUTPUT_PATH = ROOT / "starred-repositories.md"
DATA_PATH = ROOT / "docs" / "data" / "stars.json"

CATEGORY_RULES = [
    (
        "Riset & Akademik",
        [
            r"\bacademic\b",
            r"\bhumanizer\b",
            r"\bmenuliscep4t\b",
            r"\bsitaka\b",
            r"\bmakalah\b",
            r"\bscholarly\b",
            r"\bdoi(?:s)?\b",
            r"\bcitation(?:s)?\b",
            r"\bresearch suite\b",
            r"\bacademic research\b",
        ],
    ),
    (
        "AI, Agent & Skill",
        [
            r"\bagent skill(?:s)?\b",
            r"\bclaude(?: code)? skill(?:s)?\b",
            r"\bskill claude\b",
            r"\bmuse skill(?:s)?\b",
            r"\bskills collection\b",
            r"\bnpx skills\b",
            r"\bobsidian-skills\b",
            r"\banti-slop\b",
            r"\bopenspec\b",
            r"\bbmad\b",
            r"\bagentic\b",
            r"\bai agents?\b",
            r"\bcoding agents?\b",
            r"\bmulti-agent\b",
            r"\bon-device ai agent\b",
            r"\bmuse(?:\.ai|4ai|mu|natix|-switcher|-workspace|-auto-approve|-active-learning)?\b",
            r"\bllm(?:\.asm|s)?\b",
            r"\bai companion\b",
            r"\bai meeting\b",
            r"\bai image upscaler\b",
            r"\bai workflow\b",
            r"\bvoice cloning\b",
            r"\belevenlabs\b",
            r"\bpopost\b",
            r"\bmoneyprinter\b",
            r"\bmonid\b",
            r"\bgemini-pro\b",
            r"\bgoogle-ai\b",
            r"\bpocketpal-ai\b",
            r"\bheadless browser for ai\b",
            r"\b3d modeling.*ai agents?\b",
            r"\bandroid_agents\b",
            r"\bkisalora-animation\b",
            r"\bclaude-animation-skills\b",
            r"\breplica-skill\b",
            r"\bmotlab\b",
            r"\bgraphify\b",
            r"\bohmyrust\b",
            r"\bmcp server\b",
        ],
    ),
    (
        "Android Root & Mod",
        [
            r"\bmagisk\b",
            r"\bzygisk\b",
            r"\brezygisk\b",
            r"\bxposed\b",
            r"\blsposed\b",
            r"\bkernelsu\b",
            r"\bsukisu\b",
            r"\bapatch\b",
            r"\bshizuku\b",
            r"\brevanced\b",
            r"\bmorphe\b",
            r"\bdebloat(?:er)?\b",
            r"\badb\b",
            r"\bbootloader\b",
            r"\bmiunlock\b",
            r"\bwaenhancer\b",
            r"\bspoof(?:ing|s)?\b",
            r"\bpixelmask\b",
            r"\bgphotosunlimited\b",
            r"\bgltools\b",
            r"\bflag_secure\b",
            r"\bquickswitch\b",
            r"\bviperfx\b",
            r"\bviperdsp\b",
            r"\bkpm\b",
            r"\btrebuchet\b",
            r"\bpixellauncherenhanced\b",
            r"\baospstackingrecent\b",
            r"\bcoloros\b",
            r"\bapkeditor\b",
            r"\bkt-flasher\b",
            r"\bcharging controller\b",
            r"\bgama\b",
            r"\bmohalaboptimazation\b",
            r"\bdeveloper-verifier\b",
            r"\bsnowbreak-antiamend\b",
            r"\bdiscordphoenixpatcher\b",
        ],
    ),
    (
        "OS, Hackintosh & Emulasi",
        [
            r"\bhackintosh\b",
            r"\bopencore\b",
            r"\bxnu\b",
            r"\bwhateverxe\b",
            r"\bhackbook\b",
            r"\bqemu\b",
            r"\bwsa(?:-next)?\b",
            r"\bwaydroid\b",
            r"\bapkstart\b",
            r"\btinydroid\b",
            r"\bvphone\b",
            r"\bidroid\b",
            r"\basoft-ios\b",
            r"\bios-riva\b",
            r"\bpostmarketos\b",
            r"\bdual-boot\b",
            r"\boswarp\b",
            r"\btiny11\b",
            r"\bnano11\b",
            r"\bsynergyos\b",
            r"\bxos\b",
            r"\blibernt\b",
            r"\bimpossible-os\b",
            r"\bvioletos\b",
            r"\bcheip-os\b",
            r"\bwildos\b",
            r"\bomarchy\b",
            r"\bdroidspaces\b",
            r"\bwindows optimization\b",
            r"\buefi\b",
            r"\bwsm\b",
            r"\bgeneric_x86_64\b",
        ],
    ),
    (
        "Ricing & Desktop UI",
        [
            r"\bdotfiles\b",
            r"\bhyprland\b",
            r"\bquickshell\b",
            r"\bwayland\b",
            r"\byasb\b",
            r"\bglazewm\b",
            r"\bwindhawk\b",
            r"\bdynamic island\b",
            r"\bstatus bar\b",
            r"\btiling window\b",
            r"\bshell replacement\b",
            r"\bdesktop environment\b",
            r"\bwallpaper\b",
            r"\blive2d\b",
            r"\bvivaldi\b",
            r"\bliquid glass\b",
            r"\bpebble-shell\b",
            r"\bcaelestia\b",
            r"\bend-?4\b",
            r"\bslowy-env\b",
            r"\bwinrust\b",
            r"\bliquidmac\b",
            r"\btheming\b",
            r"\bplasma 6\b",
            r"\bferron\b",
            r"\bstatus indicator\b",
        ],
    ),
    (
        "Jaringan, Server & Keamanan",
        [
            r"\bvpn\b",
            r"\bproxy(?:[- ]list)?\b",
            r"\bproxies\b",
            r"\bcloudflare\b",
            r"\bhome server\b",
            r"\bself-host(?:ed|ing)?\b",
            r"\bremote desktop\b",
            r"\brustdesk\b",
            r"\bssh\b",
            r"\badaway\b",
            r"\bad blocker\b",
            r"\bsherlock\b",
            r"\bnrsuite\b",
            r"\banti-detect\b",
            r"\bnet-merge\b",
            r"\blocalservers\b",
            r"\btemuku\b",
            r"\bhp-bekas-jadi-cloud\b",
            r"\btemp_email\b",
            r"\bgooshe-kun\b",
            r"\bwireless security\b",
            r"\bgetcontact\b",
        ],
    ),
    (
        "Media, Audio & Streaming",
        [
            r"\bobs(?: studio)?\b",
            r"\bobs.{0,40}\bplugin\b",
            r"\bplugin.{0,40}\bobs\b",
            r"\bstream(?:ing)?\b",
            r"\bmusic\b",
            r"\baudio\b",
            r"\bplayer\b",
            r"\bfoobar2000\b",
            r"\bspotify\b",
            r"\byoutube music\b",
            r"\bjamesdsp\b",
            r"\bjadoo-dsp\b",
            r"\bplatine\b",
            r"\bnada\b",
            r"\bscreen recorder\b",
            r"\bdemo videos\b",
            r"\bvideo editor\b",
            r"\bphoto editor\b",
            r"\bcancut\b",
            r"\bdownload(?:er| manager)\b",
            r"\bmedia plugin\b",
            r"\bplugin.{0,30}\b(?:audio|music|video)\b",
            r"\b(?:audio|music|video).{0,30}\bplugin\b",
            r"\bsoun?dboard\b",
            r"\bvoicestudio\b",
            r"\bupscayl\b",
            r"\bphotocraft\b",
            r"\bmornye\b",
            r"\bbitchord\b",
        ],
    ),
    (
        "Dev Tool, Library & Desain",
        [
            r"\b(?:vscode|vs code|visual studio code)\b",
            r"\bide\b",
            r"\bcode editor\b",
            r"\beditor\b",
            r"\bplugin\b",
            r"\bextension\b",
            r"\bcli\b",
            r"\btui\b",
            r"\bsdk\b",
            r"\blibrary\b",
            r"\bframework\b",
            r"\bui controls?\b",
            r"\bcomponents?\b",
            r"\bshadcn\b",
            r"\bchroma\.js\b",
            r"\bdesign\.md\b",
            r"\bdesign system\b",
            r"\bsvg(?:s)?\b",
            r"\bqris\b",
            r"\breverse engineer(?:ing)?\b",
            r"\bcodebase\b",
            r"\bprofiler\b",
            r"\brewrite your app\b",
            r"\bcraft anything\b",
            r"\bcrafting engine\b",
            r"\bruntime\b",
            r"\bsimulator\b",
            r"\bfast-anything\b",
        ],
    ),
    (
        "Aplikasi & Utilitas",
        [
            r"\bwhatsapp\b",
            r"\btelegram\b",
            r"\bdiscord\b",
            r"\bemail\b",
            r"\bbrowser\b",
            r"\bfile manager\b",
            r"\bfile explorer\b",
            r"\brustyfiles\b",
            r"\barke\b",
            r"\barchive manager\b",
            r"\bpdf\b",
            r"\bepub\b",
            r"\bmanga\b",
            r"\breader\b",
            r"\bnotepad\b",
            r"\bobsidian\b",
            r"\baffine\b",
            r"\bappflowy\b",
            r"\bclamui\b",
            r"\bczkawka\b",
            r"\bsquirreldisk\b",
            r"\btask manager\b",
            r"\bscreen mirroring\b",
            r"\bfile transfer\b",
            r"\btranslator\b",
            r"\bnectarlink\b",
            r"\bpalwyn\b",
            r"\bzenlink\b",
            r"\bstore\b",
            r"\bgame launcher\b",
            r"\bmonev\b",
            r"\bavatar\b",
            r"\bandroid app\b",
            r"\bdesktop app\b",
            r"\bmanager\b",
            r"\bharper\b",
            r"\baplikasi\b",
            r"\bmessaging services\b",
            r"\bclient\b",
            r"\bapp\b",
        ],
    ),
]

CATEGORY_ORDER = [category for category, _ in CATEGORY_RULES] + ["Lainnya"]
COMPILED_RULES = [
    (category, [re.compile(pattern) for pattern in patterns])
    for category, patterns in CATEGORY_RULES
]


def fetch_starred_repositories(username, token=""):
    headers = {
        "Accept": "application/vnd.github.star+json",
        "User-Agent": "starred-repos-sync",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"

    repositories = []
    page = 1
    while True:
        url = f"https://api.github.com/users/{username}/starred?per_page=100&page={page}"
        request = urllib.request.Request(url, headers=headers)
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                batch = json.load(response)
        except urllib.error.HTTPError as exc:
            raise RuntimeError(f"GitHub API returned HTTP {exc.code}: {exc.reason}") from exc
        except (urllib.error.URLError, TimeoutError) as exc:
            raise RuntimeError(f"Failed to fetch starred repositories: {exc}") from exc
        if not isinstance(batch, list):
            raise RuntimeError("GitHub API returned an unexpected response")
        if not batch:
            break
        repositories.extend(batch)
        if len(batch) < 100:
            break
        page += 1
    return repositories


def load_overrides(path=OVERRIDES_PATH):
    with path.open(encoding="utf-8") as overrides_file:
        overrides = json.load(overrides_file)
    if not isinstance(overrides, dict):
        raise ValueError("Category overrides must be a JSON object")
    unknown_categories = set(overrides.values()) - set(CATEGORY_ORDER)
    if unknown_categories:
        raise ValueError(f"Unknown override categories: {', '.join(sorted(unknown_categories))}")
    return overrides


def classify_repository(repository, overrides=None):
    name = repository.get("full_name", "")
    if overrides and name in overrides:
        return overrides[name]

    metadata = " ".join(
        [
            name,
            repository.get("description") or "",
            " ".join(repository.get("topics") or []),
        ]
    ).lower()
    for category, patterns in COMPILED_RULES:
        if any(pattern.search(metadata) for pattern in patterns):
            return category
    return "Lainnya"


def slugify(title):
    slug = title.lower()
    slug = re.sub(r"[^a-z0-9\s-]", "", slug)
    return re.sub(r"\s+", "-", slug.strip())


def markdown_cell(value, fallback="—"):
    cleaned = str(value or "").replace("|", "\\|").replace("\r", " ").replace("\n", " ").strip()
    return cleaned if cleaned else fallback


def render_markdown(username, repositories, overrides=None):
    for item in repositories:
        repository = item.get("repo")
        if not item.get("starred_at") or not isinstance(repository, dict):
            raise ValueError("GitHub returned a star without its timestamp or repository metadata")
        item["starred_at_parsed"] = datetime.fromisoformat(item["starred_at"].replace("Z", "+00:00"))
        item["category"] = classify_repository(repository, overrides)

    repositories.sort(
        key=lambda item: (item["starred_at_parsed"], item["repo"]["full_name"].lower()),
        reverse=True,
    )
    grouped = defaultdict(list)
    for item in repositories:
        grouped[item["category"]].append(item)

    latest_star = repositories[0]["starred_at_parsed"].strftime("%Y-%m-%d") if repositories else "—"
    lines = [
        "# Starred repositories",
        "",
        f"Automatically synced from [@{username}'s public GitHub stars](https://github.com/{username}?tab=stars).",
        f"Total: **{len(repositories)}** repositories · Latest star: **{latest_star}** (UTC) · Ordered from newest star to oldest.",
        "",
        "## Ringkasan kategori",
        "",
        "| Kategori | Jumlah |",
        "| --- | ---: |",
    ]

    for category in CATEGORY_ORDER:
        count = len(grouped.get(category, []))
        if count:
            lines.append(f"| [{category}](#{slugify(category)}) | {count} |")

    lines.extend(
        [
            "",
            "## Baru Di-star (15 Terbaru)",
            "",
            "| Repository | Description | Language | Starred (UTC) |",
            "| --- | --- | --- | --- |",
        ]
    )
    for item in repositories[:15]:
        repository = item["repo"]
        name = repository["full_name"]
        lines.append(
            f"| [{markdown_cell(name)}](https://github.com/{name}) "
            f"| {markdown_cell(repository.get('description'))} "
            f"| {markdown_cell(repository.get('language'))} "
            f"| {item['starred_at_parsed'].strftime('%Y-%m-%d')} |"
        )

    for category in CATEGORY_ORDER:
        items = grouped.get(category, [])
        if not items:
            continue
        lines.extend(
            [
                "",
                f"## {category}",
                "",
                "| Repository | Description | Language | Starred (UTC) |",
                "| --- | --- | --- | --- |",
            ]
        )
        for item in items:
            repository = item["repo"]
            name = repository["full_name"]
            lines.append(
                f"| [{markdown_cell(name)}](https://github.com/{name}) "
                f"| {markdown_cell(repository.get('description'))} "
                f"| {markdown_cell(repository.get('language'))} "
                f"| {item['starred_at_parsed'].strftime('%Y-%m-%d')} |"
            )
        lines.extend(["", "[↑ Kembali ke atas](#starred-repositories)"])

    return "\n".join(lines) + "\n"


def export_stars_json(repositories, path=DATA_PATH, overrides=None, last_updated=None):
    exported_repositories = []
    for item in repositories:
        repository = item.get("repo")
        if not item.get("starred_at") or not isinstance(repository, dict):
            raise ValueError("GitHub returned a star without its timestamp or repository metadata")
        full_name = repository.get("full_name")
        if not full_name:
            raise ValueError("GitHub returned a repository without its full name")
        datetime.fromisoformat(item["starred_at"].replace("Z", "+00:00"))
        exported_repositories.append(
            {
                "full_name": full_name,
                "url": repository.get("html_url") or f"https://github.com/{full_name}",
                "description": repository.get("description") or "",
                "language": repository.get("language") or "",
                "category": classify_repository(repository, overrides),
                "starred_at": item["starred_at"],
                "stars": int(repository.get("stargazers_count") or 0),
            }
        )

    exported_repositories.sort(
        key=lambda item: (item["starred_at"], item["full_name"].lower()),
        reverse=True,
    )
    updated_at = last_updated or datetime.now(timezone.utc)
    if updated_at.tzinfo is None:
        updated_at = updated_at.replace(tzinfo=timezone.utc)
    payload = {
        "metadata": {
            "total_repositories": len(exported_repositories),
            "last_updated": updated_at.astimezone(timezone.utc).isoformat().replace("+00:00", "Z"),
        },
        "repositories": exported_repositories,
    }
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return payload


def main():
    username = os.environ.get("GITHUB_USERNAME", "Dovefee")
    token = os.environ.get("GITHUB_TOKEN", "")
    repositories = fetch_starred_repositories(username, token)
    overrides = load_overrides()
    OUTPUT_PATH.write_text(render_markdown(username, repositories, overrides), encoding="utf-8")
    payload = export_stars_json(repositories, overrides=overrides)
    print(
        f"Updated {OUTPUT_PATH.name} and {DATA_PATH.relative_to(ROOT)} "
        f"with {payload['metadata']['total_repositories']} starred repositories."
    )


if __name__ == "__main__":
    main()
