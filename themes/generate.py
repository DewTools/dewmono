"""Generate native themes and the offline CLI payload from the same catalog as the site."""

import hashlib
import json
import math
import plistlib
import tomllib
import uuid
from pathlib import Path
from types import SimpleNamespace
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo
from vsix import vsix

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "internal/bundle/data"
CATALOG = json.loads((DATA / "catalog.json").read_text())
PALETTES = [SimpleNamespace(**p) for p in CATALOG["palettes"]]
ANSI = "black red green yellow blue magenta cyan white".split()


def rgb(color):
    return tuple(bytes.fromhex(color[1:]))


def encode(value):
    return json.dumps(value, indent=2, ensure_ascii=False) + "\n"


def roles(p, groups):
    return {key: getattr(p, role) for role, keys in groups.items() for key in keys.split()}


def terminal(p):
    for tool, sep in (("ghostty", " = "), ("kitty", " ")):
        values = {
            "background": p.canvas,
            "foreground": p.ink,
            ("cursor-color" if tool == "ghostty" else "cursor"): p.cursor,
        }
        if tool == "ghostty":
            values.update(
                {"cursor-text": p.canvas, "selection-background": p.selection, "selection-foreground": p.ink}
            )
            colors = [f"palette = {i}={v}" for i, v in enumerate(p.ansi)]
        else:
            values.update(
                cursor_text_color=p.canvas,
                selection_background=p.selection,
                selection_foreground=p.ink,
                active_border_color=p.cursor,
                inactive_border_color=p.note,
            )
            colors = [f"color{i} {v}" for i, v in enumerate(p.ansi)]
        yield tool, "\n".join([k + sep + v for k, v in values.items()] + colors) + "\n"

    iterm = {f"Ansi {i}": v for i, v in enumerate(p.ansi)}
    iterm.update(
        {
            "Background": p.canvas,
            "Foreground": p.ink,
            "Cursor": p.cursor,
            "Cursor Text": p.canvas,
            "Bold": p.ink,
            "Link": p.fn,
            "Selection": p.selection,
            "Selected Text": p.ink,
        }
    )
    yield (
        "iterm2",
        plistlib.dumps(
            {
                key + " Color": {
                    "Color Space": "sRGB",
                    "Alpha Component": 1.0,
                    **{k + " Component": c / 255 for k, c in zip(("Red", "Green", "Blue"), rgb(v))},
                }
                for key, v in iterm.items()
            }
        ),
    )

    alacritty = (
        f'[colors.primary]\nbackground = "{p.canvas}"\nforeground = "{p.ink}"\n'
        f'[colors.cursor]\ntext = "{p.canvas}"\ncursor = "{p.cursor}"\n'
        f'[colors.selection]\ntext = "{p.ink}"\nbackground = "{p.selection}"\n'
    )
    for section, colors in (("normal", p.ansi[:8]), ("bright", p.ansi[8:])):
        alacritty += f"[colors.{section}]\n"
        alacritty += "".join(f'{key} = "{v}"\n' for key, v in zip(ANSI, colors))
    yield "alacritty", alacritty
    yield (
        "wezterm",
        f"""[colors]
background = "{p.canvas}"
foreground = "{p.ink}"
cursor_bg = "{p.cursor}"
cursor_fg = "{p.canvas}"
cursor_border = "{p.cursor}"
selection_bg = "{p.selection}"
selection_fg = "{p.ink}"
ansi = {json.dumps(p.ansi[:8])}
brights = {json.dumps(p.ansi[8:])}
[metadata]
name = "Dew Mono {p.name}"
""",
    )
    yield (
        "tmux",
        f"""set -g status-style 'bg={p.panel},fg={p.ink}'
set -g window-status-current-style 'bg={p.selection},fg={p.fn},bold'
set -g window-status-activity-style 'fg={p.warn}'
set -g pane-border-style 'fg={p.note}'
set -g pane-active-border-style 'fg={p.cursor}'
set -g message-style 'bg={p.active},fg={p.ink}'
set -g mode-style 'bg={p.selection},fg={p.ink}'
set -g clock-mode-colour '{p.fn}'
""",
    )
    kdl = ["themes {", f"    dewmono-{p.id} {{"]
    for name in (
        "text_unselected",
        "text_selected",
        "ribbon_unselected",
        "ribbon_selected",
        "table_title",
        "table_cell_unselected",
        "table_cell_selected",
        "list_unselected",
        "list_selected",
        "frame_selected",
        "frame_unselected",
        "frame_highlight",
        "exit_code_success",
        "exit_code_error",
    ):
        fg = {
            "frame_selected": p.cursor,
            "frame_unselected": p.note,
            "frame_highlight": p.warn,
            "exit_code_success": p.add,
            "exit_code_error": p.delete,
            "table_title": p.fn,
        }.get(name, p.ink)
        bg = p.selection if name.endswith("_selected") else p.canvas
        kdl += [f"        {name} {{"]
        for key, val in zip(
            ["base", "background", "emphasis_0", "emphasis_1", "emphasis_2", "emphasis_3"],
            [fg, bg, p.fn, p.add, p.keyword, p.type],
        ):
            kdl.append(f'            {key} "{val}"')
        kdl.append("        }")
    yield "zellij", "\n".join(kdl + ["    }", "}", ""])


def syntax(p):
    return [
        ("comment", p.note, "italic"),
        ("keyword, storage, keyword.operator", p.keyword, ""),
        ("entity.name.function, support.function, variable.function", p.fn, ""),
        ("entity.name.type, entity.name.class, support.type, support.class, storage.type", p.type, ""),
        ("string, constant.other.symbol, markup.inline.raw", p.str, ""),
        ("constant.numeric, constant.language, constant.character", p.num, ""),
        ("variable, punctuation", p.ink, ""),
        ("markup.inserted", p.add, ""),
        ("markup.deleted, invalid", p.delete, ""),
        ("markup.heading, entity.name.tag", p.fn, "bold"),
    ]


def editor(p):
    rules = [
        dict(scope=scope, settings=dict(foreground=color, fontStyle=style))
        for scope, color, style in syntax(p)
    ]
    base = dict(
        background=p.canvas,
        foreground=p.ink,
        caret=p.cursor,
        selection=p.selection,
        lineHighlight=p.active,
        invisibles=p.note,
    )
    yield "textmate", plistlib.dumps(dict(name=p.label, settings=[dict(settings=base)] + rules))
    colors = roles(
        p,
        {
            "canvas": "editor.background terminal.background tab.activeBackground input.background",
            "ink": "editor.foreground foreground terminal.foreground sideBar.foreground tab.activeForeground",
            "panel": "sideBar.background statusBar.background activityBar.background editorGroupHeader.tabsBackground tab.inactiveBackground titleBar.activeBackground",
            "selection": "editor.selectionBackground list.activeSelectionBackground terminal.selectionBackground",
            "active": "editor.lineHighlightBackground list.hoverBackground",
            "note": "editorLineNumber.foreground tab.inactiveForeground",
            "cursor": "editorCursor.foreground terminalCursor.foreground focusBorder tab.activeBorderTop",
            "add": "gitDecoration.addedResourceForeground editorGutter.addedBackground",
            "del": "gitDecoration.deletedResourceForeground editorError.foreground editorGutter.deletedBackground",
            "warn": "editorWarning.foreground gitDecoration.modifiedResourceForeground",
        },
    )
    colors.update(
        {
            "diffEditor.insertedTextBackground": p.add + "33",
            "diffEditor.removedTextBackground": p.delete + "33",
        }
    )
    for i, color in enumerate(p.ansi):
        colors["terminal.ansi" + ("Bright" if i >= 8 else "") + ANSI[i % 8].title()] = color
    yield (
        "vscode",
        encode(
            dict(
                name=p.label,
                type=p.mode,
                colors=colors,
                tokenColors=rules,
                semanticHighlighting=True,
                semanticTokenColors=roles(
                    p,
                    {
                        "fn": "function method",
                        "type": "type class interface enum",
                        "num": "number",
                        "keyword": "keyword",
                        "str": "string",
                    },
                ),
            )
        ),
    )

    style = roles(
        p,
        {
            "canvas": "background editor.background terminal.background tab.active_background",
            "ink": "text editor.foreground terminal.foreground editor.active_line_number",
            "panel": "panel.background status_bar.background title_bar.background tab_bar.background surface.background elevated_surface.background tab.inactive_background editor.gutter.background",
            "note": "text.muted editor.line_number",
            "cursor": "border.focused text.accent",
            "active": "editor.active_line.background border",
            "selection": "element.selected",
            "add": "created success",
            "del": "deleted error",
            "warn": "modified warning",
        },
    )
    style["players"] = [dict(cursor=p.cursor, background=p.active, selection=p.selection)]
    style["syntax"] = {
        key: {"color": v}
        for key, v in roles(
            p,
            {
                "note": "comment comment.doc",
                "keyword": "keyword operator",
                "type": "type constructor",
                "fn": "function function.method",
                "num": "number boolean constant",
                "str": "string",
                "ink": "variable punctuation",
            },
        ).items()
    }
    style["syntax"]["comment"]["font_style"] = "italic"
    for i, color in enumerate(p.ansi):
        style["terminal.ansi." + ("bright_" if i >= 8 else "") + ANSI[i % 8]] = color
    yield (
        "zed",
        encode(
            dict(
                name=p.label, author="Dew Tools", themes=[dict(name=p.label, appearance=p.mode, style=style)]
            )
        ),
    )

    lua = ['vim.cmd("highlight clear")', f'vim.g.colors_name = "dewmono-{p.id}"']
    for group, color in roles(
        p,
        {
            "ink": "Normal NormalFloat Identifier",
            "note": "Comment LineNr NonText",
            "keyword": "Keyword Statement Operator PreProc",
            "type": "Type Special",
            "num": "Number Boolean Constant",
            "fn": "Function Title Directory",
            "str": "String",
            "add": "Added DiagnosticOk",
            "del": "Removed DiagnosticError",
            "warn": "Changed DiagnosticWarn",
            "cursor": "CursorLineNr",
        },
    ).items():
        extra = {
            "Normal": f', bg="{p.canvas}"',
            "NormalFloat": f', bg="{p.panel}"',
            "Comment": ", italic=true",
        }.get(group, "")
        lua.append(f'vim.api.nvim_set_hl(0, "{group}", {{fg="{color}"{extra}}})')
    for group, color in dict(
        CursorLine=p.active,
        Visual=p.selection,
        DiffAdd=p.add,
        DiffDelete=p.delete,
        DiffChange=p.warn,
        Cursor=p.cursor,
    ).items():
        fg = f', fg="{p.canvas}"' if group.startswith("Diff") or group == "Cursor" else ""
        lua.append(f'vim.api.nvim_set_hl(0, "{group}", {{bg="{color}"{fg}}})')
    lua.extend(f'vim.g.terminal_color_{i} = "{v}"' for i, v in enumerate(p.ansi))
    yield "neovim", "\n".join(lua) + "\n"


def agents(p):
    shared = roles(
        p,
        {
            "note": "syntaxComment",
            "keyword": "syntaxKeyword syntaxOperator",
            "fn": "syntaxFunction",
            "ink": "syntaxVariable syntaxPunctuation text",
            "str": "syntaxString",
            "num": "syntaxNumber",
            "type": "syntaxType",
            "add": "success",
            "del": "error",
            "warn": "warning",
            "cursor": "accent",
            "selection": "border",
        },
    )
    pi = roles(
        p,
        {
            "cursor": "borderAccent customMessageLabel",
            "active": "borderMuted scrollbarTrack userMessageBg",
            "note": "muted dim thinkingText mdLinkUrl mdCodeBlockBorder mdQuote mdQuoteBorder mdHr thinkingOff thinkingMinimal scrollbarThumb",
            "ink": "userMessageText customMessageText toolTitle toolOutput toolDiffContext searchMatchText",
            "selection": "selectedBg searchMatchBg",
            "panel": "customMessageBg toolPendingBg toolSuccessBg toolErrorBg",
            "fn": "mdHeading mdLink thinkingLow",
            "str": "mdCode mdCodeBlock",
            "type": "mdListBullet thinkingMedium",
            "add": "toolDiffAdded bashMode",
            "del": "toolDiffRemoved thinkingMax",
            "keyword": "thinkingHigh",
            "num": "thinkingXhigh",
        },
    )
    yield (
        "pi",
        encode(
            {
                "name": p.key,
                "appearance": p.mode,
                "colors": shared | pi,
                "export": dict(pageBg=p.canvas, cardBg=p.panel, infoBg=p.active),
            }
        ),
    )
    oc = roles(
        p,
        {
            "fn": "primary info markdownHeading markdownLink markdownLinkText markdownListEnumeration",
            "type": "secondary markdownEmph markdownListItem",
            "note": "textMuted borderSubtle diffContext diffLineNumber markdownBlockQuote markdownHorizontalRule",
            "cursor": "borderActive",
            "canvas": "background diffContextBg diffLineNumberBg",
            "panel": "backgroundPanel backgroundMenu",
            "active": "backgroundElement",
            "ink": "markdownText markdownStrong markdownImageText markdownCodeBlock",
            "str": "markdownCode markdownImage",
            "add": "diffAdded diffHighlightAdded",
            "del": "diffRemoved diffHighlightRemoved",
            "warn": "diffHunkHeader",
        },
    )
    for key, color in (("Added", p.add), ("Removed", p.delete)):
        bg = "#" + "".join(f"{round(a * 0.86 + b * 0.14):02X}" for a, b in zip(rgb(p.canvas), rgb(color)))
        oc[f"diff{key}Bg"] = oc[f"diff{key}LineNumberBg"] = bg
    yield "opencode", encode({"theme": shared | oc})


def xcode(p):
    # Xcode 27 stores perceptual lightness, chroma and hue in radians (OKLCH).
    def lch(color):
        r, g, b = [
            v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in (c / 255 for c in rgb(color))
        ]
        long = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
        m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
        s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
        a = 1.9779984951 * long - 2.428592205 * m + 0.4505937099 * s
        b = 0.0259040371 * long + 0.7827717662 * m - 0.808675766 * s
        return dict(
            gamut="P3",
            opacity=1,
            chroma=dict(exact=math.hypot(a, b)),
            hue=dict(radians=math.atan2(b, a) % math.tau),
            lightness=dict(exact=0.2104542553 * long + 0.793617785 * m - 0.0040720468 * s),
        )

    keys = roles(
        p,
        {
            "ink": "plainText debugger projectMember.variable otherMember.variable",
            "note": "comment commentEmphasized invisibles",
            "active": "currentLineHighlight",
            "selection": "selectedTextBackgroundColor",
            "add": "diffAddition",
            "del": "diffDeletion",
            "keyword": "keyword keyword.attribute preprocessor",
            "str": "string string.regex",
            "type": "typeDeclaration projectType otherType projectType.class otherType.class",
            "fn": "memberDeclaration projectMember.function otherMember.function link",
            "num": "number number.character projectMember.constant otherMember.constant",
            "cursor": "insertionPointColor",
        },
    )
    overrides = {}
    for key, color in keys.items():
        field = (
            "colorWithOpacity"
            if key in ("currentLineHighlight", "selectedTextBackgroundColor", "diffAddition", "diffDeletion")
            else "color"
        )
        overrides[key] = {field: lch(color)}
    return encode(
        dict(
            fileVersion=1,
            recipe=dict(
                colorScheme=p.mode,
                background=dict(customColor=lch(p.canvas)),
                palette=dict(
                    primary=dict(custom=lch(p.canvas)),
                    secondary=dict(custom=lch(p.panel)),
                    colorOverrides=overrides,
                ),
            ),
        )
    )


def prompts(p):
    def escape(hex_color):
        return r"\033[38;2;%d;%d;%dm" % rgb(hex_color)

    yield (
        "bash",
        (
            r"PS1='\["
            + escape(p.fn)
            + r"\]\u@\h \["
            + escape(p.str)
            + r"\]\w \["
            + escape(p.cursor)
            + r"\]\$\[\033[0m\] '"
            + "\n"
        ),
    )
    yield "zsh", "PROMPT='%F{" + p.fn + "}%n@%m %F{" + p.str + "}%~ %F{" + p.cursor + "}%#%f '\n"
    yield (
        "starship",
        f"""palette = '{p.key}'
[palettes.{p.key}]
"""
        + "".join(f'{name} = "{v}"\n' for name, v in zip(ANSI, p.ansi))
        + f"""purple = "{p.ansi[5]}"
bright-purple = "{p.ansi[13]}"
bright-green = "{p.add}"
bright-red = "{p.delete}"
[directory]
style = "bold {p.fn}"
[git_branch]
style = "bold {p.type}"
[character]
success_symbol = "[❯](bold {p.cursor})"
error_symbol = "[❯](bold {p.delete})"
""",
    )


def generate():
    data = {}
    contributed = []
    for p in PALETTES:
        p.label = "Dew Mono " + p.name
        p.key = "dewmono-" + p.id
        p.delete = getattr(p, "del")
        p.mode = "dark" if p.dark else "light"
        for exporter in (terminal, editor, agents, prompts):
            for target, content in exporter(p):
                data[f"{target}/{p.key}"] = content
        data[f"xcode/{p.key}"] = xcode(p)
        contributed.append(
            dict(label=p.label, uiTheme="vs-dark" if p.dark else "vs", path=f"./themes/{p.key}.json")
        )
    data["vscode/package.json"] = encode(
        dict(
            name="dewmono-themes",
            displayName="Dew Mono",
            publisher="dewtools",
            version=version(),
            engines={"vscode": "^1.70.0"},
            categories=["Themes"],
            contributes={"themes": contributed},
        )
    )
    data["vscode/dewmono.vsix"] = vsix(data, version())
    # iTerm reloads dynamic profiles by GUID, including the selected palette.
    for p in PALETTES:
        profile = plistlib.loads(data[f"iterm2/{p.key}"])
        profile["Name"] = p.label
        profile["Guid"] = str(uuid.uuid5(uuid.NAMESPACE_URL, f"https://mono.dew.tools/{p.id}"))
        data[f"profile/{p.key}"] = encode(profile)
    return data


def version():
    return tomllib.loads((ROOT / "font/src/build-plan.toml").read_text())["buildPlans"]["DewMono"][
        "namingOverride"
    ]["version"]


def fonts():
    data = {}
    for edition in ("", "Nerd"):
        package = f"DewMono{edition}-{version()}"
        with ZipFile(ROOT / f"font/dist/{package}.zip") as z:
            folder = package + "/"
            hashes = {
                path: digest
                for digest, path in (
                    line.split("  ", 1) for line in z.read(folder + "SHA256SUMS").decode().splitlines()
                )
            }
            family = "DewMonoCursive" + edition
            paths = [
                f"ttf/{family}/{family}-{style}.ttf" for style in ("Regular", "Italic", "Bold", "BoldItalic")
            ]
            paths.extend(k for k in hashes if k.startswith("licenses/"))
            for path in paths:
                value = z.read(folder + path)
                if hashlib.sha256(value).hexdigest() != hashes[path]:
                    raise ValueError(f"Corrupt font package entry {path}")
                data[path] = value
    return data


if __name__ == "__main__":
    with ZipFile(DATA / "themes.zip", "w") as archive:
        for name, content in (generate() | fonts()).items():
            archive.writestr(ZipInfo(name), content, compress_type=ZIP_DEFLATED)
