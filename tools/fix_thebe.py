#!/usr/bin/env python3
"""
fix_thebe.py
------------
Post-build utility for SoftCloud MyST documentation sites.

Resolves:
1. Console debug output:
   [Debug] thebe-core (v0.5.0) – {coreModule: Object} (thebe-core.min.js, line 2)
   Removes thebe-core / thebe-react console.debug invocations across all output bundles.
2. Source Map loading errors (x2):
   Failed to load resource: the server responded with a status of 404 () (thebe-core.min.js.map, line 0)
   - Strips dangling //# sourceMappingURL=thebe-core.min.js.map comments from thebe-core.min.js.
   - Generates valid empty source map artifact(s) thebe-core.min.js.map.
3. Hydration & outline behavior patches in compiled MyST bundles:
   - Emits `sc:myst-hydrated` strictly post-commit from root `useEffect`.
   - Collapses mobile/tablet DocumentOutline (`< 1024px`) by default while keeping desktop open.
"""

import sys
import os
import re
import json
from pathlib import Path

VALID_SOURCEMAP_CONTENT = json.dumps({
    "version": 3,
    "file": "thebe-core.min.js",
    "sources": [],
    "mappings": ""
}, indent=2) + "\n"


def strip_thebe_console_debug(js_code: str) -> tuple[str, int]:
    """
    Scans for console.debug calls whose first argument relates to thebe
    (e.g., `thebe-core...`, `thebe-react...`, "thebe-core...") and replaces them
    with `void 0` while strictly preserving statement balance and syntax.
    """
    target = "console.debug("
    idx = 0
    res = []
    count = 0
    while True:
        pos = js_code.find(target, idx)
        if pos == -1:
            res.append(js_code[idx:])
            break

        call_start = pos + len(target)
        sub = js_code[call_start:call_start + 16]
        is_thebe = any(
            sub.startswith(q + prefix)
            for q in ("`", '"', "'")
            for prefix in ("thebe-", "thebe:")
        )

        if is_thebe:
            depth = 1
            i = call_start
            in_quote = None
            escape = False
            brace_stack = []
            while i < len(js_code) and depth > 0:
                ch = js_code[i]
                if escape:
                    escape = False
                elif ch == "\\":
                    escape = True
                elif in_quote == "`":
                    if ch == "`":
                        in_quote = None
                    elif ch == "$" and i + 1 < len(js_code) and js_code[i + 1] == "{":
                        brace_stack.append("}")
                        i += 1
                elif in_quote in ('"', "'"):
                    if ch == in_quote:
                        in_quote = None
                else:
                    if ch in ('"', "'", "`"):
                        in_quote = ch
                    elif ch == "(":
                        depth += 1
                    elif ch == ")":
                        depth -= 1
                    elif ch == "{" and brace_stack:
                        brace_stack.append("}")
                    elif ch == "}" and brace_stack:
                        brace_stack.pop()
                i += 1

            count += 1
            res.append(js_code[idx:pos])
            res.append("void 0")
            idx = i
        else:
            res.append(js_code[idx:call_start])
            idx = call_start

    return "".join(res), count


def strip_thebe_sourcemap(js_code: str) -> tuple[str, int]:
    """Removes sourceMappingURL directives referencing thebe-core.min.js.map."""
    pat_line = r"(?:\r?\n)?//#\s*sourceMappingURL=thebe-core\.min\.js\.map[^\r\n]*"
    pat_block = r"/\*#\s*sourceMappingURL=thebe-core\.min\.js\.map\s*\*/"

    new_code, n1 = re.subn(pat_line, "", js_code)
    new_code, n2 = re.subn(pat_block, "", new_code)
    return new_code, (n1 + n2)


def patch_myst_hydration_and_lang(js_code: str) -> tuple[str, int]:
    """Aligns compiled MyST React bundles with localized <html lang>, search .sr-only, and switcher host."""
    count = 0
    lang_repl = 'lang:(typeof document!="undefined"&&document.documentElement.getAttribute("lang"))||"en"'
    js_code, n = re.subn(r'lang:(?:"en"|`en`)', lang_repl, js_code)
    count += n

    if 'document.querySelector(".myst-search-bar .sr-only")' not in js_code:
        search_pat = re.compile(
            r'\(0,([A-Za-z_$][\w$]*)\.jsx\)\((["`])span\2,'
            r'\{className:\2myst-search-text-placeholder hidden sm:block grow\2,children:\2Search\2\}\)'
        )
        js_code, n = search_pat.subn(
            lambda m: (
                f'(0,{m.group(1)}.jsx)("span",{{className:"sr-only",children:(typeof document!="undefined"&&'
                f'document.querySelector(".myst-search-bar .sr-only")?.textContent)||"Search"}}),'
                + m.group(0)
            ),
            js_code,
        )
        count += n

    if 'id:"softcloud-lang-switcher-root"' not in js_code:
        theme_pat = re.compile(
            r'\(0,([A-Za-z_$][\w$]*)\.jsx\)\(([A-Za-z_$][\w$]*),\{className:(["`])w-8 h-8 ml-3\3\}\)'
        )
        js_code, n = theme_pat.subn(
            lambda m: (
                f'(0,{m.group(1)}.jsx)("div",{{id:"softcloud-lang-switcher-root","data-sc-lang-switcher":"1",'
                f'"data-sc-base-url":(typeof document!="undefined"&&'
                f'document.getElementById("softcloud-lang-switcher-root")?.getAttribute("data-sc-base-url"))||""}}),'
                + m.group(0)
            ),
            js_code,
        )
        count += n

    if 'id:"softcloud-account-menu-root"' not in js_code:
        theme_pat = re.compile(
            r'\(0,([A-Za-z_$][\w$]*)\.jsx\)\(([A-Za-z_$][\w$]*),\{className:(["`])w-8 h-8 ml-3\3\}\)'
        )
        js_code, n = theme_pat.subn(
            lambda m: (
                m.group(0)
                + f',(0,{m.group(1)}.jsx)("div",{{id:"softcloud-account-menu-root",className:"sc-acc-host",'
                f'"data-sc-account-menu":"1",'
                f'"data-sc-base-url":(typeof document!="undefined"&&'
                f'document.getElementById("softcloud-account-menu-root")?.getAttribute("data-sc-base-url"))||'
                f'(typeof window!="undefined"&&window.__SC_ROOT_BASE_URL__)||"",'
                f'"data-auth-state":(typeof document!="undefined"&&'
                f'document.getElementById("softcloud-account-menu-root")?.getAttribute("data-auth-state"))||"unresolved"}})'
            ),
            js_code,
        )
        count += n

    if 'id:"sc-canonical-sidebar"' not in js_code:
        sidebar_nav_pat = re.compile(
            r'(className:(["`])myst-primary-sidebar-nav[^"`]*\2,children:\[.{0,900}?'
            r'\(0,([A-Za-z_$][\w$]*)\.jsx\)\([A-Za-z_$][\w$]*,\{headings:[A-Za-z_$][\w$]*\}\)\}\))\]\}\)'
        )
        js_code, n = sidebar_nav_pat.subn(
            lambda m: (
                f'{m.group(1)},((typeof document!="undefined"&&(window.__SC_HAS_SSR_SIDEBAR__??'
                f'(window.__SC_HAS_SSR_SIDEBAR__=Boolean(document.getElementById("sc-canonical-sidebar")))))?'
                f'(0,{m.group(3)}.jsx)("aside",{{id:"sc-canonical-sidebar",className:"sc-canonical-sidebar",'
                f'"aria-label":(typeof document!="undefined"&&'
                f'document.getElementById("sc-canonical-sidebar")?.getAttribute("aria-label"))||"Handbook navigation"}}):null)]}})'
            ),
            js_code,
        )
        count += n

    if 'id:"softcloud-breadcrumbs-root"' not in js_code:
        bc_pat = re.compile(
            r'children:\[(!([A-Za-z_$][\w$]*)&&\(0,([A-Za-z_$][\w$]*)\.jsx\)\(([A-Za-z_$][\w$]*),'
            r'\{kind:([A-Za-z_$][\w$]*)\.kind,frontmatter:\{\.\.\.\5\.frontmatter,downloads:[A-Za-z_$][\w$]*\},'
            r'className:(["`])mb-8 pt-9\6)'
        )
        js_code, n = bc_pat.subn(
            lambda m: (
                f'children:[{m.group(5)}.slug&&{m.group(5)}.slug!=="index"&&'
                f'(0,{m.group(3)}.jsx)("div",{{id:"softcloud-breadcrumbs-root",className:"sc-breadcrumbs-host",'
                f'"data-sc-breadcrumbs":"1","data-sc-page-slug":{m.group(5)}.slug,'
                f'"data-sc-base-url":(typeof document!="undefined"&&'
                f'document.getElementById("softcloud-breadcrumbs-root")?.getAttribute("data-sc-base-url"))||'
                f'(typeof window!="undefined"&&window.__SC_ROOT_BASE_URL__)||""}}),'
                + m.group(1)
            ),
            js_code,
        )
        count += n

    is_root_router_bundle = bool(
        re.search(r'let\{theme:[^}]+,BASE_URL:[A-Za-z_$][\w$]*\}=', js_code)
    )
    if is_root_router_bundle and '__scUseNavigate' not in js_code:
        chunk_import_pat = re.compile(
            r'import\{([^{}]*\bf as [A-Za-z_$][\w$]*,[^{}]*\bl as [A-Za-z_$][\w$]*[^{}]*)\}'
            r'from(["`])([^"`]*/build/_shared/chunk-[^"`]+\.js)\2;'
        )
        js_code, n = chunk_import_pat.subn(
            lambda m: f'import{{c as __scUseNavigate,{m.group(1)}}}from{m.group(2)}{m.group(3)}{m.group(2)};',
            js_code,
            count=1,
        )
        count += n

    if '__SC_MYST_HYDRATED__' not in js_code:
        root_pat = re.compile(
            r'(let\{theme:[^}]+,BASE_URL:([A-Za-z_$][\w$]*)\}=[A-Za-z_$][\w$]*\(\),'
            r'[A-Za-z_$][\w$]*=\(0,([A-Za-z_$][\w$]*)\.useCallback\)\([^;]+?;)'
        )
        js_code, n = root_pat.subn(
            lambda m: (
                f'{m.group(1)}(0,{m.group(3)}.useEffect)(()=>{{if(typeof window!=="undefined")'
                f'{{window.__SC_MYST_HYDRATED__=!0;window.dispatchEvent(new CustomEvent("sc:myst-hydrated"))}}}},[]);'
            ),
            js_code,
        )
        count += n

    if is_root_router_bundle and '__scMystNavigate' not in js_code:
        nav_root_pat = re.compile(
            r'(let\{theme:[^}]+,BASE_URL:([A-Za-z_$][\w$]*)\}=[A-Za-z_$][\w$]*\(\),'
            r'[A-Za-z_$][\w$]*=\(0,([A-Za-z_$][\w$]*)\.useCallback\)\([^;]+?;)'
        )
        js_code, n = nav_root_pat.subn(
            lambda m: (
                f'{m.group(1)}let __scNav=(typeof __scUseNavigate==="function"?__scUseNavigate():null);'
                f'(0,{m.group(3)}.useEffect)(()=>{{if(typeof window==="undefined")return;'
                f'const baseRoot=(typeof window.__SC_ROOT_BASE_URL__==="string"?window.__SC_ROOT_BASE_URL__:"").replace(/\\/+$/,"");'
                f'const activeBase=String({m.group(2)}||"").replace(/\\/+$/,"");'
                f'const runNav=(target)=>{{if(typeof __scNav==="function")return __scNav(target);'
                f'if(typeof window.__scRouterNavigate==="function")return window.__scRouterNavigate(target);'
                f'window.location.assign(target);}};'
                f'window.__scMystNavigate=(to)=>{{'
                f'let u;try{{u=new URL(String(to||""),window.location.href);}}catch{{return;}}'
                f'if(u.origin!==window.location.origin){{window.location.assign(u.href);return;}}'
                f'const cleanPath=(u.pathname.replace(/\\/+$/,"")||"/");'
                f'const curPath=(window.location.pathname.replace(/\\/+$/,"")||"/");'
                f'const rel=(baseRoot&&cleanPath.startsWith(baseRoot+"/")?cleanPath.slice(baseRoot.length):(cleanPath===baseRoot?"/":cleanPath));'
                f'if(rel==="/"||/^\\/(?:pl|de|es|fr)$/.test(rel)){{window.location.assign(u.href);return;}}'
                f'if(activeBase&&activeBase!==baseRoot){{if(cleanPath!==activeBase&&!cleanPath.startsWith(activeBase+"/")){{window.location.assign(u.href);return;}}}}'
                f'else if(/^\\/(?:pl|de|es|fr)(?:\\/|$)/.test(rel)){{window.location.assign(u.href);return;}}'
                f'if(cleanPath===curPath&&u.search===window.location.search){{if(u.hash&&u.hash!==window.location.hash){{window.location.hash=u.hash;}}return;}}'
                f'const target=u.pathname+u.search+u.hash;'
                f'const reduced=Boolean(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);'
                f'if(typeof document==="undefined"||typeof document.startViewTransition!=="function"||reduced||window.__scVtInFlight){{runNav(target);return;}}'
                f'window.__scVtInFlight=!0;let done;const p=new Promise(res=>{{done=res;}});'
                f'const tm=setTimeout(()=>{{window.__scVtInFlight=!1;window.__scVtFinish=null;done();}},1500);'
                f'const cleanupVt=()=>{{clearTimeout(tm);window.__scVtInFlight=!1;window.__scVtFinish=null;}};'
                f'window.__scVtFinish=()=>{{cleanupVt();done();}};'
                f'try{{const vt=document.startViewTransition(()=>{{runNav(target);return p;}});'
                f'if(vt){{'
                f'vt.ready&&typeof vt.ready.catch==="function"&&vt.ready.catch(()=>{{}});'
                f'vt.updateCallbackDone&&typeof vt.updateCallbackDone.catch==="function"&&vt.updateCallbackDone.catch(()=>{{}});'
                f'vt.finished&&typeof vt.finished.then==="function"&&vt.finished.then(cleanupVt,cleanupVt);'
                f'}}}}'
                f'catch(err){{cleanupVt();runNav(target);}}'
                f'}};return()=>{{delete window.__scMystNavigate;}};}}'
                f',[__scNav,{m.group(2)}]);'
            ),
            js_code,
        )
        count += n

    if '__scVtFinish' not in js_code and '.state.location' in js_code:
        hi_pat = re.compile(
            r'let\[([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*)\]=([A-Za-z_$][\w$]*)\.useState\(([A-Za-z_$][\w$]*)\.state\.location\);'
            r'return \3\.useLayoutEffect\(\(\)=>\4\.subscribe\(([A-Za-z_$][\w$]*)=>\{\5\.location!==\1&&\2\(\5\.location\)\}\),\[\1\]\),'
        )
        js_code, n = hi_pat.subn(
            lambda m: (
                f'{m.group(0)}{m.group(3)}.useEffect(()=>{{typeof window!="undefined"&&'
                f'(window.__scRouterNavigate=n=>{m.group(4)}.navigate(n));'
                f'if({m.group(4)}.state.navigation.state==="idle"&&typeof window!="undefined"&&'
                f'typeof window.__scVtFinish=="function"){{let fn=window.__scVtFinish;window.__scVtFinish=null;'
                f'requestAnimationFrame(()=>fn())}}}},[{m.group(1)}]),'
            ),
            js_code,
        )
        count += n

    if '__scStaticJsonFetch' not in js_code and 'searchParams.set("_data"' in js_code:
        xr_pat = re.compile(
            r'(async function ([A-Za-z_$][\w$]*)\(([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*)=0\)\{'
            r'let ([A-Za-z_$][\w$]*)=new URL\(\3\.url\);)\6\.searchParams\.set\("_data",\4\);'
        )
        js_code, n = xr_pat.subn(
            lambda m: (
                f'{m.group(1)}{m.group(6)}.searchParams.set("_data",{m.group(4)});'
                f'if(typeof window!=="undefined"&&window.__remixContext?.state?.loaderData?.root?.MODE==="static"&&'
                f'{m.group(3)}.method==="GET"){{const __scStaticJsonFetch=!0;'
                f'const ld=window.__remixContext?.state?.loaderData||{{}};const rootLd=ld.root||{{}};'
                f'if({m.group(4)}==="root")return new Response(JSON.stringify(rootLd),{{status:200,headers:{{"Content-Type":"application/json"}}}});'
                f'const cleanP={m.group(6)}.pathname.replace(/\\/+$/,"")||"/index";'
                f'let jr=await fetch(`${{cleanP}}.json`,{{signal:{m.group(3)}.signal}});'
                f'if(!jr.ok&&cleanP.split("/").length>2){{'
                f'const activeBase=String(rootLd.BASE_URL||"").replace(/\\/+$/,"");'
                f'const flatSlug=cleanP.split("/").pop();const altP=(activeBase?activeBase:"")+"/"+flatSlug;'
                f'if(altP!==cleanP){{const jr2=await fetch(`${{altP}}.json`,{{signal:{m.group(3)}.signal}});if(jr2.ok)jr=jr2;}}}}'
                f'if(!jr.ok)return jr;const page=await jr.json();const prevRoute=ld["routes/$"]||{{}};'
                f'return new Response(JSON.stringify({{config:prevRoute.config||rootLd.config,project:prevRoute.project||rootLd.project,page}}),'
                f'{{status:200,headers:{{"Content-Type":"application/json"}}}});}}'
            ),
            js_code,
        )
        count += n

    if 'myst-outline-section' in js_code:
        outline_pat = re.compile(
            r'\(0,([A-Za-z_$][\w$]*)\.useEffect\)\(\(\)=>\{([A-Za-z_$][\w$]*)\(!0\)\},\[([A-Za-z_$][\w$]*)\]\)'
        )
        js_code, n = outline_pat.subn(
            lambda m: f'(0,{m.group(1)}.useEffect)(()=>{{{m.group(2)}(Boolean({m.group(3)}))}},[{m.group(3)}])',
            js_code,
        )
        count += n

        occlusion_pat = re.compile(
            r'\(0,([A-Za-z_$][\w$]*)\.useEffect\)\(\(\)=>\{([A-Za-z_$][\w$]*)&&([A-Za-z_$][\w$]*)\(!([A-Za-z_$][\w$]*)\)\},\[\4,\2\]\)'
        )
        js_code, n = occlusion_pat.subn(
            lambda m: f'(0,{m.group(1)}.useEffect)(()=>{{}},[{m.group(4)},{m.group(2)}])',
            js_code,
        )
        count += n

        for tok in ('"transition-opacity duration-700",', "`transition-opacity duration-700`,"):
            anchor = f'"myst-outline not-prose overflow-y-auto",{tok}'
            if anchor in js_code:
                js_code = js_code.replace(anchor, '"myst-outline not-prose overflow-y-auto",')
                count += 1

        if 'data-sc-outline-ssr' not in js_code:
            outline_ssr_pat = re.compile(
                r'\(0,([A-Za-z_$][\w$]*)\.jsx\)\((["`])nav\2,\{suppressHydrationWarning:!0,children:([A-Za-z_$][\w$]*)\}\)'
            )
            js_code, n = outline_ssr_pat.subn(
                lambda m: (
                    f'(typeof document!="undefined"&&'
                    f'document.querySelector(\'[data-sc-outline-ssr="1"]\')?'
                    f'(0,{m.group(1)}.jsx)("div",{{"data-state":"closed",className:"myst-outline-section","data-sc-outline-ssr":"1"}}):'
                    f'{m.group(0)})'
                ),
                js_code,
            )
            count += n
        else:
            for old_cond in (
                '!window.__SC_MYST_HYDRATED__&&document.querySelector(\'[data-sc-outline-ssr="1"]\')',
                '!__scScanned&&document.querySelector(\'[data-sc-outline-ssr="1"]\')',
            ):
                if old_cond in js_code:
                    js_code = js_code.replace(old_cond, 'document.querySelector(\'[data-sc-outline-ssr="1"]\')')
                    count += 1

    js_code, wa_count = patch_myst_webawesome_hydration(js_code)
    js_code, nav_count = patch_myst_nav_drawer(js_code)
    js_code, shell_count = patch_myst_shell_geometry(js_code)
    return js_code, count + wa_count + nav_count + shell_count


def patch_myst_nav_drawer(js_code: str) -> tuple[str, int]:
    """Patches MyST book-theme navigation drawer for modal dismissal, close button, route reset, and ARIA."""
    count = 0

    # 1. TopNav menu button: add type="button", aria-expanded, aria-controls, and hydration-safe localized label
    if 'aria-controls:"myst-primary-sidebar"' not in js_code:
        menu_btn_pat = re.compile(
            r'\(0,([A-Za-z_$][\w$]*)\.jsxs\)\((["`])button\2,\{'
            r'className:\2myst-top-nav-menu-button([^\2]*)\2,'
            r'onClick:\(\)=>\{([A-Za-z_$][\w$]*)\(!([A-Za-z_$][\w$]*)\)\},'
            r'children:\[(.*?),\(0,\1\.jsx\)\(\2span\2,\{className:\2sr-only\2,children:\2Open Menu\2\}\)\]\}\)'
        )
        js_code, n = menu_btn_pat.subn(
            lambda m: (
                f'(0,{m.group(1)}.jsxs)("button",{{type:"button",className:"myst-top-nav-menu-button{m.group(3)}",'
                f'"aria-expanded":{m.group(5)}?"true":"false","aria-controls":"myst-primary-sidebar",'
                f'onClick:()=>{{{m.group(4)}(!{m.group(5)})}},children:[{m.group(6)},'
                f'(0,{m.group(1)}.jsx)("span",{{className:"sr-only",children:(typeof document!="undefined"&&'
                f'document.querySelector(".myst-top-nav-menu-button .sr-only")?.textContent)||"Open Menu"}})]}})'
            ),
            js_code,
        )
        count += n

    # 2. Navigation overlay (sD): render backdrop even when hide_toc=true clears headings when nav is present
    if 'window.__scNavDrawerDismiss("backdrop")' not in js_code:
        sd_sig = re.search(
            r'nav:([A-Za-z_$][\w$]*),headings:([A-Za-z_$][\w$]*),footer:[^}]+\}\)=>\{let\[([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*)\]=([A-Za-z_$][\w$]*)\(\)',
            js_code,
        )
        nav_var = sd_sig.group(1) if sd_sig else "o"
        overlay_pat = re.compile(
            r'(\(0,([A-Za-z_$][\w$]*)\.jsxs\)\(\2\.Fragment,\{children:\[)'
            r'([A-Za-z_$][\w$]*)&&!([A-Za-z_$][\w$]*)&&([A-Za-z_$][\w$]*)&&'
            r'\(0,\2\.jsx\)\((["`])div\6,\{className:\6(myst-navigation-overlay[^\6]*)\6,style:\{marginTop:([A-Za-z_$][\w$]*)\},onClick:\(\)=>([A-Za-z_$][\w$]*)\(!1\)\}\)'
        )
        js_code, n = overlay_pat.subn(
            lambda m: (
                f'{m.group(1)}{m.group(3)}&&!{m.group(4)}&&({nav_var}||{m.group(5)})&&'
                f'(0,{m.group(2)}.jsx)("div",{{className:"{m.group(7)}","aria-hidden":"true",'
                f'style:{{marginTop:{m.group(8)}}},onClick:()=>{{typeof window!="undefined"&&window.__scNavDrawerDismiss?'
                f'window.__scNavDrawerDismiss("backdrop"):{m.group(9)}(!1)}}}})'
            ),
            js_code,
        )
        count += n

    # 3. PrimarySidebar (MS): add id, modal dialog ARIA while open, visible close button header, and state bridge
    oa_fn = None
    if 'data-sc-drawer-open' not in js_code:
        ms_pat = re.compile(
            r'(var\s+[A-Za-z_$][\w$]*=\(\{sidebarRef:([A-Za-z_$][\w$]*),nav:([A-Za-z_$][\w$]*),footer:[^,]+,navbarEnd:[^,]+,headings:[^,]+,hide_toc:([A-Za-z_$][\w$]*),mobileOnly:[^}]+\}\)=>\{.*?)'
            r'\[([A-Za-z_$][\w$]*)\]=([A-Za-z_$][\w$]*)\(\)'
            r'(.*?return)'
            r'(\(0,([A-Za-z_$][\w$]*)\.useEffect\)\(\(\)=>\{setTimeout\(\(\)=>\{[^}]+\},500\)\},\[[^\]]+\]\),)'
            r'([A-Za-z_$][\w$]*\?\(0,([A-Za-z_$][\w$]*)\.jsx\)\((["`])div\12,\{ref:\2,)'
            r'(.*?myst-primary-sidebar-pointer.*?children:\[)'
            r'(\(0,\11\.jsxs\)\(\12div\12,\{className:\12myst-primary-sidebar-nav )'
        )
        m_ms = ms_pat.search(js_code)
        if m_ms:
            oa_fn = m_ms.group(6)
            open_v = m_ms.group(5)
            nav_v = m_ms.group(3)
            hidetoc_v = m_ms.group(4)
            react_ns = m_ms.group(9)
            jsx_ns = m_ms.group(11)

            def _repl_ms(m: re.Match[str]) -> str:
                effects = (
                    f'(0,{react_ns}.useEffect)(()=>{{if(typeof window==="undefined")return;'
                    f'window.__scSetNavDrawerOpen=__scSetOpen;'
                    f'return()=>{{if(window.__scSetNavDrawerOpen===__scSetOpen)delete window.__scSetNavDrawerOpen}}}},[__scSetOpen]),'
                    f'(0,{react_ns}.useEffect)(()=>{{if(typeof window==="undefined")return;'
                    f'window.dispatchEvent(new CustomEvent("sc:nav-drawer-state",{{detail:{{open:{open_v}}}}}))}},[{open_v}]),'
                )
                sidebar_attrs = (
                    f'id:"myst-primary-sidebar","data-sc-shell-drawer":"1","data-sc-drawer-open":{open_v}?"true":"false",'
                    f'"data-sc-hide-toc":{nav_v}&&{hidetoc_v}?"true":"false",'
                    f'role:{open_v}?"dialog":void 0,"aria-modal":{open_v}?"true":void 0,'
                    f'"aria-label":{open_v}?(typeof window!="undefined"&&window.__scGetNavDrawerLabel?window.__scGetNavDrawerLabel("drawer"):"Navigation menu"):void 0,'
                    f'tabIndex:{open_v}?-1:void 0,'
                )
                header = (
                    f'{open_v}&&(0,{jsx_ns}.jsxs)("div",{{className:"myst-primary-sidebar-header flex items-center justify-between px-4 py-3 border-b border-myst-border shrink-0 lg:hidden",'
                    f'children:[(0,{jsx_ns}.jsx)("span",{{className:"myst-primary-sidebar-title text-sm font-semibold text-myst-text",'
                    f'children:typeof window!="undefined"&&window.__scGetNavDrawerLabel?window.__scGetNavDrawerLabel("title"):"Menu"}}),'
                    f'(0,{jsx_ns}.jsx)("button",{{type:"button",className:"myst-drawer-close-button flex items-center justify-center w-10 h-10 rounded-lg text-myst-text-secondary hover:text-myst-text hover:bg-myst-surface focus-visible:outline outline-myst-focus-outline outline-2",'
                    f'"aria-label":typeof window!="undefined"&&window.__scGetNavDrawerLabel?window.__scGetNavDrawerLabel("close"):"Close menu",'
                    f'title:typeof window!="undefined"&&window.__scGetNavDrawerLabel?window.__scGetNavDrawerLabel("close"):"Close menu",'
                    f'onClick:()=>{{typeof window!="undefined"&&window.__scNavDrawerDismiss?window.__scNavDrawerDismiss("close-button"):__scSetOpen(!1)}},'
                    f'children:(0,{jsx_ns}.jsx)("svg",{{xmlns:"http://www.w3.org/2000/svg",viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:2,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true",width:"1.25rem",height:"1.25rem",children:(0,{jsx_ns}.jsx)("path",{{d:"M6 6L18 18M18 6L6 18"}})}})}})]}}),'
                )
                return f'{m.group(1)}[{open_v},__scSetOpen]={oa_fn}(){m.group(7)}{m.group(8)}{effects}{m.group(10)}{sidebar_attrs}{m.group(13)}{header}{m.group(14)}'

            js_code, n = ms_pat.subn(_repl_ms, js_code, count=1)
            count += n

    # 4. PrimarySidebar topnav items (qQ): close drawer when clicking any navigation link
    if 'window.__scNavDrawerDismiss("navigation")' not in js_code:
        if not oa_fn:
            m_oa = re.search(r'let\[[A-Za-z_$][\w$]*,[A-Za-z_$][\w$]*\]=([A-Za-z_$][\w$]*)\(\)', js_code)
            oa_fn = m_oa.group(1) if m_oa else "Oa"
        qq_pat = re.compile(
            r'(function\s+[A-Za-z_$][\w$]*\(\{item:([A-Za-z_$][\w$]*)\}\)\{var\s+[^;]+;let\s+([A-Za-z_$][\w$]*)=[A-Za-z_$][\w$]*\(\);)'
            r'(.*?myst-primary-sidebar-item-short.*?)(children:\2\.title\}\);)'
            r'(let\[([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*)\]=.*?myst-primary-sidebar-item-title.*?)'
            r'(onClick:\(\)=>\8\(!\7\))'
            r'(.*?myst-primary-sidebar-item-link.*?)(children:\w+\.title\})'
        )
        js_code, n = qq_pat.subn(
            lambda m: (
                f'{m.group(1)[:-1]},[,__scCloseNav]={oa_fn}();'
                f'{m.group(4)}onClick:()=>{{typeof window!="undefined"&&window.__scNavDrawerDismiss?window.__scNavDrawerDismiss("navigation"):__scCloseNav(!1)}},{m.group(5)}'
                f'{m.group(6)}onClick:()=>{{{m.group(8)}(!{m.group(7)}),{m.group(2)}.url&&(typeof window!="undefined"&&window.__scNavDrawerDismiss?window.__scNavDrawerDismiss("navigation"):__scCloseNav(!1))}}'
                f'{m.group(10)}onClick:()=>{{typeof window!="undefined"&&window.__scNavDrawerDismiss?window.__scNavDrawerDismiss("navigation"):__scCloseNav(!1)}},{m.group(11)}'
            ),
            js_code,
            count=1,
        )
        count += n

    return js_code, count


def patch_myst_shell_geometry(js_code: str) -> tuple[str, int]:
    """Align MyST React bundles to B1=1024px, B2=1280px, and stable data-sc-shell-* hooks."""
    count = 0

    # 1. TopNav (HQ): add data-sc-shell-header="1" and migrate menu button wrapper xl:hidden -> lg:hidden
    if '"data-sc-shell-header":"1"' not in js_code and "myst-top-nav myst-bg-translucent" in js_code:
        js_code, n = re.subn(
            r'(className:"myst-top-nav myst-bg-translucent)',
            r'"data-sc-shell-header":"1",\1',
            js_code,
            count=1,
        )
        count += n

    menu_wrap_pat = re.compile(
        r'\{"lg:hidden":[A-Za-z_$][\w$]*&&[A-Za-z_$][\w$]*,"xl:hidden":!\([A-Za-z_$][\w$]*&&[A-Za-z_$][\w$]*\)\}'
    )
    js_code, n = menu_wrap_pat.subn('"lg:hidden"', js_code)
    count += n

    # 2. PrimarySidebar (MS) & overlay (sD): B1 1280px -> 1024px + stable rail/nav/drawer hooks
    if 'id:"myst-primary-sidebar"' in js_code and '"data-sc-shell-drawer":"1"' not in js_code:
        js_code, n = re.subn(r'(id:"myst-primary-sidebar",)', r'\1"data-sc-shell-drawer":"1",', js_code, count=1)
        count += n

    if "myst-primary-sidebar-pointer" in js_code and '"data-sc-shell-rail":"1"' not in js_code:
        ptr_wrap_pat = re.compile(
            r'(\.jsxs\)\((["`])div\2,\{)(className:(?:\(0,[A-Za-z_$][\w$]*\.default\)\()?\2myst-primary-sidebar-pointer)'
        )
        js_code, n = ptr_wrap_pat.subn(r'\1"data-sc-shell-rail":"1",\3', js_code)
        count += n

    if "myst-primary-sidebar-nav" in js_code and '"data-sc-shell-nav-list":"1"' not in js_code:
        nav_wrap_pat = re.compile(
            r'(\.jsxs\)\((["`])div\2,\{)(className:\2myst-primary-sidebar-nav\b)'
        )
        js_code, n = nav_wrap_pat.subn(r'\1"data-sc-shell-nav-list":"1",\3', js_code)
        count += n

    replacements = (
        ('`xl:${', '`lg:${'),
        ('"grid-gap xl:w-full xl:pointer-events-none overflow-auto"', '"grid-gap lg:w-full lg:pointer-events-none"'),
        ('"max-xl:w-[75vw] max-xl:max-w-[350px] max-xl:!top-0 max-xl:h-screen"', '"max-lg:w-[75vw] max-lg:max-w-[350px] max-lg:!top-0 max-lg:h-screen"'),
        ('"max-xl:z-40 xl:z-30"', '"max-lg:z-40 lg:z-30"'),
        ('"xl:col-margin-left flex-col","overflow-hidden max-xl:h-full"', '"lg:col-margin-left flex-col","overflow-hidden max-lg:h-full"'),
        ('"hidden xl:flex"', '"hidden lg:flex"'),
        ('myst-primary-sidebar-navbar-end xl:hidden', 'myst-primary-sidebar-navbar-end lg:hidden'),
        ('"ml-3 xl:ml-0 mr-3 max-w-[350px]"', '"ml-3 lg:ml-0 mr-3 max-w-[350px]"'),
        ('max-xl:z-40 xl:z-30 bg-black opacity-50 max-xl:!mt-0', 'max-lg:z-40 lg:z-30 bg-black opacity-50 max-lg:!mt-0'),
        ('border-myst-border shrink-0 xl:hidden', 'border-myst-border shrink-0 lg:hidden'),
    )
    for old, new in replacements:
        if old in js_code:
            js_code = js_code.replace(old, new)
            count += 1

    # Remove {"lg:hidden":e&&i} hiding of PrimarySidebar at >=1024px when hide_toc is true
    if 'id:"myst-primary-sidebar"' in js_code:
        hide_toc_cls_pat = re.compile(r',\{"lg:hidden":[A-Za-z_$][\w$]*&&[A-Za-z_$][\w$]*\}')
        js_code, n = hide_toc_cls_pat.subn('', js_code, count=1)
        count += n

    # 3. Document Outline (RY): add data-sc-shell-outline="1"
    if '"myst-outline' in js_code and '"data-sc-shell-outline":"1"' not in js_code:
        outline_pat = re.compile(
            r'(\.jsxs\)\((["`])nav\2,\{ref:[A-Za-z_$][\w$]*,"aria-label":"Document Outline",)'
        )
        js_code, n = outline_pat.subn(r'\1"data-sc-shell-outline":"1",', js_code)
        count += n

    # 4. Page layout (chunk-WGW5MSUV.js): B2 = 1280px for isMargin outline switch & body-track article hook
    if 'id:"skip-to-frontmatter"' in js_code and '"data-sc-shell-article":"1"' not in js_code:
        js_code, n = re.subn(
            r'(id:"skip-to-frontmatter",)',
            r'\1"data-sc-shell-article":"1",',
            js_code,
            count=1,
        )
        count += n

    is_margin_pat = re.compile(
        r'([A-Za-z_$][\w$]*)\((["`])\(min-width:\s*1024px\)\2\)'
    )
    if 'lg:col-margin-right' in js_code or is_margin_pat.search(js_code):
        js_code, n = is_margin_pat.subn(r'\1("(min-width: 1280px)")', js_code)
        count += n

    return js_code, count


def patch_myst_webawesome_hydration(js_code: str) -> tuple[str, int]:
    """Align React's placeholder expectations with the server-rendered Web Awesome hosts."""
    count = 0
    dc_target_prev = (
        'function Dc(l,t){return l==="textarea"||l==="noscript"||'
        '(t&&(t.id==="softcloud-lang-switcher-root"||t.id==="softcloud-breadcrumbs-root"||'
        '(typeof t.className=="string"&&t.className.includes("sc-wa-host"))))'
    )
    dc_target = 'function Dc(l,t){return l==="textarea"||l==="noscript"||(t&&t.id==="softcloud-lang-switcher-root")'
    dc_target_orig = 'function Dc(l,t){return l==="textarea"||l==="noscript"'
    dc_repl = (
        'function Dc(l,t){return l==="textarea"||l==="noscript"||'
        '(t&&(t.id==="softcloud-lang-switcher-root"||t.id==="softcloud-breadcrumbs-root"||'
        't.id==="softcloud-account-menu-root"||t.id==="sc-canonical-sidebar"||'
        't["data-sc-outline-ssr"]==="1"||'
        '(typeof t.className=="string"&&t.className.includes("sc-wa-host"))))'
    )
    if dc_target_prev in js_code and '.id==="sc-canonical-sidebar"' not in js_code:
        js_code = js_code.replace(dc_target_prev, dc_repl)
        count += 1
    elif dc_target in js_code and '.id==="sc-canonical-sidebar"' not in js_code:
        js_code = js_code.replace(dc_target, dc_repl)
        count += 1
    elif dc_target_orig in js_code and 't.id==="softcloud-lang-switcher-root"' not in js_code:
        js_code = js_code.replace(dc_target_orig, dc_repl)
        count += 1
    elif '.id==="sc-canonical-sidebar"' not in js_code:
        ud_pat = re.compile(
            r'function ([A-Za-z_$][\w$]*)\(([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*)\)'
            r'\{return \2===(["`])textarea\4\|\|\2===\4noscript\4(?!\|\|\()'
        )
        js_code, n = ud_pat.subn(
            lambda m: (
                f'function {m.group(1)}({m.group(2)},{m.group(3)}){{return '
                f'{m.group(2)}==={m.group(4)}textarea{m.group(4)}||{m.group(2)}==={m.group(4)}noscript{m.group(4)}||'
                f'({m.group(3)}&&({m.group(3)}.id==="softcloud-lang-switcher-root"||'
                f'{m.group(3)}.id==="softcloud-breadcrumbs-root"||'
                f'{m.group(3)}.id==="softcloud-account-menu-root"||'
                f'{m.group(3)}.id==="sc-canonical-sidebar"||'
                f'{m.group(3)}["data-sc-outline-ssr"]==="1"||'
                f'(typeof {m.group(3)}.className=="string"&&{m.group(3)}.className.includes("sc-wa-host"))))'
            ),
            js_code,
        )
        count += n

    lh_target = 'if(l.nodeName.toLowerCase()!==t.toLowerCase()){if(!a&&(l.nodeName!=="INPUT"||l.type!=="hidden"))break}'
    lh_repl = (
        'if(l.nodeName.toLowerCase()!==t.toLowerCase()&&!(n&&typeof n.className=="string"&&'
        'n.className.includes("sc-wa-host")&&l.nodeName.startsWith("WA-"))){'
        'if(!a&&(l.nodeName!=="INPUT"||l.type!=="hidden"))break}'
    )
    if lh_target in js_code and 'l.nodeName.startsWith("WA-")' not in js_code:
        js_code = js_code.replace(lh_target, lh_repl)
        count += 1
    elif '.nodeName.startsWith("WA-")' not in js_code:
        tf_pat = re.compile(
            r'function ([A-Za-z_$][\w$]*)\(([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*)\)'
            r'\{for\(;\2\.nodeType===1;\)\{var ([A-Za-z_$][\w$]*)=\4;'
            r'if\(\2\.nodeName\.toLowerCase\(\)!==\3\.toLowerCase\(\)\)'
            r'\{if\(!\5&&\(\2\.nodeName!==(["`])INPUT\7\|\|\2\.type!==\7hidden\7\)\)break\}'
        )
        js_code, n = tf_pat.subn(
            lambda m: (
                f'function {m.group(1)}({m.group(2)},{m.group(3)},{m.group(4)},{m.group(5)})'
                f'{{for(;{m.group(2)}.nodeType===1;){{var {m.group(6)}={m.group(4)};'
                f'if({m.group(2)}.nodeName.toLowerCase()!=={m.group(3)}.toLowerCase()&&'
                f'!({m.group(4)}&&typeof {m.group(4)}.className=="string"&&'
                f'{m.group(4)}.className.includes("sc-wa-host")&&{m.group(2)}.nodeName.startsWith("WA-"))){{'
                f'if(!{m.group(5)}&&({m.group(2)}.nodeName!=={m.group(7)}INPUT{m.group(7)}||'
                f'{m.group(2)}.type!=={m.group(7)}hidden{m.group(7)}))break}}'
            ),
            js_code,
        )
        count += n

    return js_code, count


def process_webawesome_hydration(html_dir: str) -> bool:
    """Apply the production component hydration rules without localized layout changes."""
    root = Path(html_dir)
    if not root.is_dir():
        print(f"Missing built fixture directory: {html_dir}", file=sys.stderr)
        return False
    patched = 0
    for bundle in sorted(root.rglob("*.js")):
        original = bundle.read_text(encoding="utf-8")
        updated, count = patch_myst_webawesome_hydration(original)
        if count:
            bundle.write_text(updated, encoding="utf-8")
            patched += 1
    print(f"[OK] Applied production Web Awesome hydration rules to {patched} fixture bundle(s)")
    return True


def patch_myst_storage_resilience(js_code: str) -> tuple[str, int]:
    """Guards MyST/Remix browser storage accesses against SecurityError when storage is blocked."""
    count = 0

    # 1. Theme hook useState read in MyST layout (prevents render crash caught by Root ErrorBoundary)
    js_code, n = re.subn(
        r"let ([A-Za-z_$][\w$]*)=([A-Za-z_$][\w$]*)\(\),([A-Za-z_$][\w$]*)=localStorage\.getItem\(([A-Za-z_$][\w$]*)\);",
        r"let \1=\2(),\3=null;try{\3=localStorage.getItem(\4)}catch{}",
        js_code,
    )
    count += n

    # 2. Theme hook useEffect write in MyST layout
    js_code, n = re.subn(
        r"([A-Za-z_$][\w$]*)\(([A-Za-z_$][\w$]*)\)&&\(([A-Za-z_$][\w$]*)\?localStorage\.setItem\(([A-Za-z_$][\w$]*),\2\):([A-Za-z_$][\w$]*)\(\2\)\)",
        r"\1(\2)&&(\3?(()=>{try{localStorage.setItem(\4,\2)}catch{}})():\5(\2))",
        js_code,
    )
    count += n

    # 1b. Storage helper & theme hook in Vite / React Router v7 book-theme (Hi/Ui)
    js_code, n = re.subn(
        r'function ([A-Za-z_$][\w$]*)\(([A-Za-z_$][\w$]*)\)\{if\(typeof window==(["`])object\3\)return \2\?window\.localStorage:window\.sessionStorage\}',
        r'function \1(\2){try{if(typeof window=="object")return \2?window.localStorage:window.sessionStorage}catch{}}',
        js_code,
    )
    count += n

    js_code, n = re.subn(
        r'(let ([A-Za-z_$][\w$]*)=[A-Za-z_$][\w$]*\([A-Za-z_$][\w$]*\),([A-Za-z_$][\w$]*)=)([A-Za-z_$][\w$]*)\.getItem\(([A-Za-z_$][\w$]*)\)',
        r'\1(()=>{try{return \4.getItem(\5)}catch{return null}})()',
        js_code,
    )
    count += n

    js_code, n = re.subn(
        r'([A-Za-z_$][\w$]*\(([A-Za-z_$][\w$]*)\)&&)([A-Za-z_$][\w$]*)\.setItem\(([A-Za-z_$][\w$]*),\2\)',
        r'\1(()=>{try{\3.setItem(\4,\2)}catch{}})()',
        js_code,
    )
    count += n

    # 3. Pre-paint theme <script> generator (must stay aligned with inline HTML script for hydration)
    js_code, n = re.subn(
        r"let ([A-Za-z_$][\w$]*)=`localStorage\.getItem\(\$\{JSON\.stringify\(([A-Za-z_$][\w$]*)\)\}\)`,",
        r"let \1=`(()=>{try{return localStorage.getItem(${JSON.stringify(\2)})}catch{return null}})()`,",
        js_code,
    )
    count += n

    js_code, n = re.subn(
        r"([A-Za-z_$][\w$]*)=`sessionStorage\.getItem\(\$\{JSON\.stringify\(([A-Za-z_$][\w$]*)\)\}\)`",
        r"\1=`(()=>{try{return sessionStorage.getItem(${JSON.stringify(\2)})}catch{return null}})()`",
        js_code,
    )
    count += n

    # 4. Announcement banner localStorage read/write
    js_code, n = re.subn(
        r"(?<!return )localStorage\.getItem\(`myst-dismissed-banner-\$\{([A-Za-z_$][\w$]*)\}`\)",
        r"(()=>{try{return localStorage.getItem(`myst-dismissed-banner-${\1}`)}catch{return null}})()",
        js_code,
    )
    count += n

    js_code, n = re.subn(
        r'(?<!try\{)localStorage\.setItem\(`myst-dismissed-banner-\$\{([A-Za-z_$][\w$]*)\}`,(["`])true\2\)',
        r'(()=>{try{localStorage.setItem(`myst-dismissed-banner-${\1}`,"true")}catch{}})()',
        js_code,
    )
    count += n

    # 5. Remix ScrollRestoration sessionStorage setItem & catch-block removeItem
    js_code, n = re.subn(
        r"(?<!try\{)(?<!\.)sessionStorage\.setItem\(([^(),]+),JSON\.stringify\(([^()]+)\)\)",
        r"(()=>{try{sessionStorage.setItem(\1,JSON.stringify(\2))}catch{}})()",
        js_code,
    )
    count += n

    js_code, n = re.subn(
        r"catch\(([A-Za-z_$][\w$]*)\)\{console\.error\(\1\),sessionStorage\.removeItem\(([A-Za-z_$][\w$]*)\)\}",
        r"catch(\1){try{sessionStorage.removeItem(\2)}catch{}}",
        js_code,
    )
    count += n

    return js_code, count


def patch_html_storage_resilience(html_code: str) -> tuple[str, int]:
    """Guards inline MyST/Remix <script> storage calls in static HTML against SecurityError."""
    count = 0

    for storage_obj in ("localStorage", "sessionStorage"):
        theme_target = f'const savedTheme = {storage_obj}.getItem("myst:theme");'
        theme_repl = (
            f'const savedTheme = (()=>{{try{{return {storage_obj}.getItem("myst:theme")}}catch{{return null}}}})();'
        )
        if theme_target in html_code:
            html_code = html_code.replace(theme_target, theme_repl)
            count += 1

    html_code, n = re.subn(
        r"catch\(([A-Za-z_$][\w$]*)\)\{console\.error\(\1\),sessionStorage\.removeItem\(([A-Za-z_$][\w$]*)\)\}",
        r"catch(\1){try{sessionStorage.removeItem(\2)}catch{}}",
        html_code,
    )
    count += n

    return html_code, count


def process_thebe(html_dir: str) -> bool:
    """Processes built HTML directory to sanitize thebe debug logs and sourcemap errors."""
    if not os.path.isdir(html_dir):
        print(f"Directory {html_dir} does not exist; skipping Thebe artifact processing.", file=sys.stderr)
        return False

    print(f"[INFO] Processing Thebe artifacts and sourcemaps in {html_dir}...")

    # 1. Ensure valid thebe-core.min.js.map at root of html_dir
    root_map_path = os.path.join(html_dir, "thebe-core.min.js.map")
    with open(root_map_path, "w", encoding="utf-8") as f:
        f.write(VALID_SOURCEMAP_CONTENT)
    print(f"[OK] Written {root_map_path}")

    js_patched = 0
    html_patched = 0
    maps_written = 1

    # 2. Traverse html_dir
    for root_path, _, files in os.walk(html_dir):
        # If directory contains any thebe JS/CSS bundle, write map companion
        if "thebe-core.min.js" in files or any("thebe" in f for f in files if f.endswith((".js", ".css"))):
            sub_map_path = os.path.join(root_path, "thebe-core.min.js.map")
            if sub_map_path != root_map_path:
                with open(sub_map_path, "w", encoding="utf-8") as f:
                    f.write(VALID_SOURCEMAP_CONTENT)
                maps_written += 1

        for fname in files:
            fpath = os.path.join(root_path, fname)

            # Process JavaScript bundles
            if fname.endswith(".js"):
                try:
                    with open(fpath, "r", encoding="utf-8", errors="ignore") as f:
                        content = f.read()

                    mod_content, dbg_count = strip_thebe_console_debug(content)
                    mod_content, map_count = strip_thebe_sourcemap(mod_content)
                    mod_content, hyd_count = patch_myst_hydration_and_lang(mod_content)
                    mod_content, str_count = patch_myst_storage_resilience(mod_content)

                    if dbg_count > 0 or map_count > 0 or hyd_count > 0 or str_count > 0:
                        with open(fpath, "w", encoding="utf-8") as f:
                            f.write(mod_content)
                        js_patched += 1
                        rel = os.path.relpath(fpath, html_dir)
                        print(
                            f"[OK] Patched {rel} (stripped {dbg_count} debug call(s), "
                            f"{map_count} sourcemap directive(s), {hyd_count} hydration patch(es), "
                            f"{str_count} storage guard(s))"
                        )

                except Exception as e:
                    print(f"[WARN] Error processing JS {fpath}: {e}", file=sys.stderr)

            # Process CSS bundles to fix unresolved /myst_assets_folder/_assets/ references
            elif fname.endswith(".css"):
                try:
                    with open(fpath, "r", encoding="utf-8", errors="ignore") as f:
                        content = f.read()
                    if "/myst_assets_folder/_assets/" in content:
                        content = content.replace("/myst_assets_folder/_assets/", "/build/_assets/")
                        with open(fpath, "w", encoding="utf-8") as f:
                            f.write(content)
                except Exception as e:
                    print(f"[WARN] Error processing CSS {fpath}: {e}", file=sys.stderr)

            # Process HTML pages for attribute spacing & storage resilience
            elif fname.endswith(".html"):
                try:
                    with open(fpath, "r", encoding="utf-8") as f:
                        content = f.read()

                    orig_content = content
                    content = re.sub(
                        r'(id="softcloud-lang-switcher-root"[^>]*>(?:.*?</div>)?</div>)\s+(<button)',
                        r"\1\2",
                        content,
                        flags=re.DOTALL,
                    )
                    content, _ = patch_html_storage_resilience(content)

                    if content != orig_content:
                        with open(fpath, "w", encoding="utf-8") as f:
                            f.write(content)
                        html_patched += 1

                except Exception as e:
                    print(f"[WARN] Error processing HTML {fpath}: {e}", file=sys.stderr)

    print(
        f"[OK] Thebe sanitization complete: {js_patched} bundle(s) patched, "
        f"{html_patched} HTML page(s) injected, {maps_written} source map(s) verified."
    )
    return True


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: fix_thebe.py <html_output_directory>")
        print("Example: fix_thebe.py _build/html")
        sys.exit(1)
    success = (
        process_webawesome_hydration(sys.argv[1])
        if "--webawesome-only" in sys.argv[2:]
        else process_thebe(sys.argv[1])
    )
    sys.exit(0 if success else 1)
