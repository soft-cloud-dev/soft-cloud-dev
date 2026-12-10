#!/usr/bin/env python3
"""Deterministically derive decorative art from the unchanged rc.3 canonical geometry.
Usage: python scripts/gen_grammar.py [package-root] [output-root]
Only stdlib; all geometry stays in the source 512-unit coordinate system.
"""
import argparse, hashlib, html, json, math
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('root', nargs='?', default='.')
parser.add_argument('out', nargs='?')
a = parser.parse_args()
root = Path(a.root).resolve()
out = Path(a.out).resolve() if a.out else root
G = json.loads((root/'grammar.json').read_text())
C = json.loads((root/'canonical-geometry.json').read_text())
T = json.loads((root/'tokens.json').read_text())
Y = json.loads((root/'typography.json').read_text())
N = list(C['symbols'])
assert N == list(G['families']) and C['version'] == G['sourceVersion']


def fmt(v):
    return f'{v:.6f}'.rstrip('0').rstrip('.') if abs(v)>0.0000005 else '0'


def pts(s):
    return [tuple(map(float,p.split(','))) for p in s.split()]


def pointstr(p):
    return ' '.join(f'{fmt(x)},{fmt(y)}' for x,y in p)


def cross(a,b):
    return a[0]*b[1]-a[1]*b[0]


def vec(theta):
    t=math.radians(theta)
    return (math.cos(t),math.sin(t))


def clip(poly, direction, side):
    """Clip a source polygon by a half-plane through canonical origin."""
    def d(p): return side*cross(direction,(p[0]-256,p[1]-256))
    res=[]
    for p,q in zip(poly,poly[1:]+poly[:1]):
        dp,dq=d(p),d(q)
        ip,iq=dp>=-1e-8,dq>=-1e-8
        if ip: res.append(p)
        if ip!=iq:
            t=dp/(dp-dq)
            res.append((p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])))
    return res


def sector(n, poly):
    axis=G['families'][n]['axis']; half=180/C['symbols'][n]['symmetryOrder']
    return clip(clip(poly,vec(axis-half),1),vec(axis+half),-1)


def poly(p, fill, extra=''):
    return f'<polygon points="{p}" fill="{fill}" {extra}/>'


def shape(n, k, fill):
    s=C['symbols'][n]; b=s['base']; c=s['cutter']
    if k=='branch':
        if c['type']=='rotational-path':
            return f'<path d="{c["bladePath"]}" fill="{fill}"/>'
        return poly(pointstr(sector(n,pts(c['points']))),fill)
    attr=f'stroke="{fill}" stroke-width="8" stroke-linejoin="round"' if k=='contour' else ''
    ink='none' if k=='contour' else fill
    if b['type']=='circle':
        if k=='facet':
            half=180/s['symmetryOrder']; axis=G['families'][n]['axis']; r=b['r']
            p=vec(axis-half); q=vec(axis+half)
            return f'<path d="M 256 256 L {fmt(256+r*p[0])} {fmt(256+r*p[1])} A {r} {r} 0 0 1 {fmt(256+r*q[0])} {fmt(256+r*q[1])} Z" fill="{ink}"/>'
        return f'<circle cx="{b["cx"]}" cy="{b["cy"]}" r="{b["r"]}" fill="{ink}" {attr}/>'
    if k=='facet': return poly(pointstr(sector(n,pts(b['points']))),ink)
    return poly(b['points'],ink,attr)


def mix(s,b,k):
    return '#'+''.join(f'{round(int(s[i:i+2],16)*(1-k)+int(b[i:i+2],16)*k):02X}' for i in (1,3,5))


def palette(n,t):
    mode='dark' if t.endswith('dark') else 'light'
    surface=Y['text'][mode]['surface']
    hc_pair=T[n]['hc'][mode]
    hc_path=f'graphics/hc-{mode}/{n}'
    if t.startswith('mono'):
        accent='#FFFFFF' if mode=='dark' else '#0B0F19'; base=mix(surface,accent,.38)
        tone_seed=accent
    elif t.startswith('hc'):
        base=hc_pair['base']; accent=hc_pair['cutter']; tone_seed=base
    else:
        base=T[n][mode]['base']; accent=T[n][mode]['cutter']; tone_seed=base
    return {
        'surface':surface,
        'base':base,
        'accent':accent,
        'hc': {'base': hc_pair['base'], 'accent': hc_pair['cutter'], 'mark': f'svg/{n}-hc{"" if mode=="light" else "-dark"}.svg', 'path': hc_path},
        **{k:mix(surface,tone_seed,v) for k,v in G['toneMix'].items()}
    }


def at(n,k,p,x,y,size,rot=0):
    # No non-uniform scaling. Source geometry and angles are preserved.
    return f'<g transform="translate({fmt(x)} {fmt(y)}) rotate({fmt(rot)}) scale({fmt(size/512)}) translate(-256 -256)">{shape(n,k,p)}</g>'


def build_particle_css(flow_rules=''):
    """Emit opt-in CSS rules and closed-loop harmonic keyframes for natural particle motion."""
    pc = G['patternParticles']
    dur = pc['durationMs']
    ease = pc['easing']
    orbits = pc['orbits']
    rules = [
        f'.pattern-root,.flow-root{{--particle-duration:{dur}ms;}}',
        '.particle{transform-box:view-box;}'
    ]
    if flow_rules:
        rules.append(flow_rules)
    media = []
    for orb in orbits:
        pid = orb['id']
        media.append(
            f'#play:target .particle--{pid},'
            f'#play[data-particles="active"] .particle--{pid},'
            f'#play[data-flow="active"] .particle--{pid}'
            f'{{animation:particle-orbit-{pid} var(--particle-duration) {ease} infinite;}}'
        )
        media.append(
            f'@keyframes particle-orbit-{pid}{{'
            f'0%,100%{{transform:translate(0px,0px) rotate(0deg);}}'
            f'25%{{transform:translate({orb["dx1"]}px,{orb["dy1"]}px) rotate({orb["r1"]}deg);}}'
            f'50%{{transform:translate({orb["dx2"]}px,{orb["dy2"]}px) rotate({orb["r2"]}deg);}}'
            f'75%{{transform:translate({orb["dx3"]}px,{orb["dy3"]}px) rotate({orb["r3"]}deg);}}'
            f'}}'
        )
    return f'<style>{"".join(rules)}@media (prefers-reduced-motion: no-preference){{{"".join(media)}}}</style>'


def is_outside_quiet_zone(x, y, size, pattern_name):
    """Ensure a particle's painted envelope + max orbital excursion stays strictly outside the quiet zone."""
    qz = G.get('quietZone', {}).get(pattern_name)
    if not qz:
        return True
    x0, y0, x1, y1 = qz
    # Canonical max radius is 220/512 of size; add configured orbital excursion buffer.
    radius = size * (220.0 / 512.0) + G['patternParticles'].get('quietBufferPx', 28)
    return (x + radius < x0) or (x - radius > x1) or (y + radius < y0) or (y - radius > y1)


def wrap_as_particle(elem, x, y, idx):
    orbits = G['patternParticles']['orbits']
    pid = orbits[idx % len(orbits)]['id']
    return f'<g class="particle particle--{pid}" style="transform-origin:{fmt(x)}px {fmt(y)}px">{elem}</g>'


def svg(w,h,title,body,bg=None,css=''):
    background=f'<rect width="{w}" height="{h}" fill="{bg}"/>' if bg else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" shape-rendering="geometricPrecision"><title>{html.escape(title)}</title>{css}{background}{body}</svg>\n'


def module(n,k,p):
    step=C['symbols'][n]['hoverRotationDeg']; a=step/2
    if k=='fragment':
        items=[('field','structure',70,300,610,0),('facet','base',286,230,490,0),('branch','accent',510,170,490,step)]
    elif k=='sequence':
        items=[('contour','layer',127,237,240,0),('facet','base',308,241,300,a),('branch','accent',525,245,350,step)]
    elif k=='frame':
        items=[('field','quiet',100,70,480,0),('facet','base',78,70,325,a),('contour','layer',614,384,420,0),('branch','accent',642,408,340,step)]
    else:
        items=[('field','structure',480,340,840,0),('contour','layer',430,360,760,0),('facet','base',600,400,630,step),('branch','accent',165,92,580,0)]
    return ''.join(at(n,k,p[role],x,y,size,r) for k,role,x,y,size,r in items)


def pattern_flow(n, p):
    """Reusable constant-flow pattern (1440x810).
    Uses a periodic 240x135 staggered lattice so translating by a lattice vector (dx, dy) and
    rotating peripheral rotors by one symmetry step (hoverRotationDeg) loops
    with zero seam at t=0/t=1 and zero accent/base intrusion in the quiet zone.
    """
    step = C['symbols'][n]['hoverRotationDeg']
    order = C['symbols'][n]['symmetryOrder']
    half = step / 2
    pf = G['patternFlow']
    dx, dy = pf['vectors'][n]
    duration = pf['durationMs']

    # L1: Static stator mesh (anchors the canvas)
    stator = []
    for row in range(-1, 7):
        for col in range(-1, 8):
            x = col * 240 + (row % 2) * 120
            y = row * 135
            stator.append(at(n, 'contour', p['quiet'], x, y, 310, 0))

    # L2: Seamless translating carrier stream (quiet field + structure facet/contour only).
    # Nodes sit on the staggered lattice x = 240*i + 120*j, y = 135*j (basis a=(240,0), b=(120,135)).
    # The drift vector must be an integer combination v = vi*a + vj*b (asserted below), so translating
    # by v maps the node set onto itself. The invariant g = vi*j - vj*i is unchanged by that
    # translation, so any cadence derived from g (rotation phase, facet/contour alternation) repeats
    # exactly at t=100%. 'layer' is deliberately not used here: in mono themes it equals 'base'.
    lx, ly = pf['lattice']
    vj = dy / ly
    vi = (dx - vj * lx / 2) / lx
    assert vi == int(vi) and vj == int(vj), f'{n}: flow vector {dx, dy} is not a lattice translation'
    vi, vj = int(vi), int(vj)
    carrier = []
    for j in range(-3, 10):
        lo = math.ceil((-480 - lx / 2 * j) / lx)
        hi = math.floor((1920 - lx / 2 * j) / lx)
        for i in range(lo, hi + 1):
            x = lx * i + lx / 2 * j
            y = ly * j
            g = vi * j - vj * i
            r = (g % order) * step
            carrier.append(at(n, 'field', p['quiet'], x, y, 250, 0))
            carrier.append(at(n, 'facet' if g % 2 == 0 else 'contour', p['structure'], x, y, 225, r))

    # L3: Peripheral symmetry-stepping accent & base rotors (strictly outside [440..1000, 180..630])
    # Because each rotor is a full symmetric group of `order` branches around (x, y),
    # rotating by `step` (360/order) maps the rotor onto itself at t=100% with 0.00% seam!
    rotors = []
    perimeter_nodes = [
        ('accent', 150,  95, 320, 0),
        ('accent', 1290, 95, 340, half),
        ('accent', 150, 715, 340, half),
        ('accent', 1290, 715, 320, 0),
        ('base',   200, 405, 300, 0),
        ('base',   1240, 405, 300, half),
    ]
    for role, x, y, sz, r0 in perimeter_nodes:
        group = ''.join(at(n, 'branch', p[role], x, y, sz, r0 + k * step) for k in range(order))
        rotors.append(f'<g class="flow-rotor" style="transform-origin:{fmt(x)}px {fmt(y)}px">{group}</g>')

    # L4: Natural buoyant particle accents in the outer corners (strictly outside quiet zone + orbital buffer)
    particles = []
    particle_nodes = [
        ('branch', 'structure', 70,  230, 150, 0),
        ('facet',  'structure', 1370, 230, 150, step),
        ('branch', 'structure', 70,  580, 150, half),
        ('facet',  'structure', 1370, 580, 150, step + half),
        ('branch', 'structure', 310,  55, 140, step),
    ]
    for idx, (kind, role, x, y, sz, r0) in enumerate(particle_nodes):
        assert is_outside_quiet_zone(x, y, sz, 'flow')
        particles.append(wrap_as_particle(at(n, kind, p[role], x, y, sz, r0), x, y, idx))

    flow_rules = (
        f'.flow-root{{--flow-dx:{dx}px;--flow-dy:{dy}px;--flow-turn:{step}deg;--flow-duration:{duration}ms;}}'
        f'.flow-carrier,.flow-rotor{{transform-box:view-box;}}'
        f'@media (prefers-reduced-motion: no-preference){{'
        f'#play:target .flow-carrier,#play[data-flow="active"] .flow-carrier{{animation:flow-drift var(--flow-duration) linear infinite;}}'
        f'#play:target .flow-rotor,#play[data-flow="active"] .flow-rotor{{animation:flow-step var(--flow-duration) linear infinite;}}'
        f'@keyframes flow-drift{{from{{transform:translate(0px,0px);}}to{{transform:translate(var(--flow-dx),var(--flow-dy));}}}}'
        f'@keyframes flow-step{{from{{transform:rotate(0deg);}}to{{transform:rotate(var(--flow-turn));}}}}'
        f'}}'
    )
    css = build_particle_css(flow_rules)
    body = (
        f'<g id="play" class="flow-root">'
        f'<g class="flow-stator">{"".join(stator)}</g>'
        f'<g class="flow-carrier">{"".join(carrier)}</g>'
        f'<g class="flow-particles">{"".join(particles)}</g>'
        f'<g class="flow-rotors">{"".join(rotors)}</g>'
        f'</g>'
    )
    return body, css


def pattern(n,k,p):
    if k == 'flow':
        return pattern_flow(n, p)
    step=C['symbols'][n]['hoverRotationDeg']
    order=C['symbols'][n]['symmetryOrder']
    half=step/2
    if k=='architecture':
        # Peripheral massing around the [440, 180, 1000, 630] quiet zone.
        # Full-strength 'accent' and 'base' elements stay strictly outside the quiet rectangle.
        common_underlay=[
            ('field','quiet',110,660,1040,0),
            ('field','structure',1350,110,980,0),
            ('contour','quiet',720,405,860,0),
            ('contour','structure',720,405,1120,half),
        ]
        family_frames={
            'pinwheel':[
                ('facet','structure',310,120,760,step),('facet','quiet',1130,690,760,step*3),
                ('facet','base',-10,260,560,half),('facet','base',1450,550,560,step+half),
                ('field','accent',95,20,500,0),('facet','accent',1325,45,590,step),
                ('field','accent',1415,765,680,0),('facet','accent',-30,710,580,half),
                ('branch','accent',1245,260,460,step),('branch','accent',195,780,480,step*2),
                ('branch','base',95,20,400,half),('branch','base',1415,765,500,step),
            ],
            'asterisk':[
                ('facet','structure',260,110,720,step),('facet','quiet',1180,700,760,step*2),
                ('facet','base',40,390,520,0),('facet','base',1400,420,540,step*3),
                ('field','accent',100,35,490,0),('facet','accent',1320,60,580,step),
                ('field','accent',1390,760,640,step),('facet','accent',60,740,560,step*2),
                ('branch','accent',1250,250,430,step),('branch','accent',720,865,470,0),
                ('branch','base',100,35,390,step*2),('branch','base',1390,760,460,step*4),
            ],
            'triskelion':[
                ('facet','structure',290,95,820,step),('facet','quiet',1150,715,840,step*2),
                ('facet','base',-20,310,580,half),('facet','base',1460,500,600,step),
                ('field','accent',95,25,510,0),('facet','accent',1315,55,620,step),
                ('field','accent',1405,765,690,0),('facet','accent',-20,705,600,step*2),
                ('branch','accent',1235,265,480,step),('branch','accent',715,875,510,step*2),
                ('branch','base',95,25,410,half),('branch','base',1405,765,520,step),
            ],
            'path':[
                ('facet','structure',330,100,820,0),('facet','quiet',1110,710,820,step),
                ('facet','base',10,300,560,0),('facet','base',1430,510,580,step),
                ('field','accent',105,25,520,0),('facet','accent',1310,48,610,step),
                ('field','accent',1410,760,710,0),('facet','accent',-35,700,600,half),
                ('branch','accent',1230,275,480,step),('branch','accent',710,870,520,0),
                ('branch','base',105,25,420,half),('branch','base',1410,760,530,step),
            ],
            'junction':[
                ('facet','structure',280,120,780,step),('facet','quiet',1160,690,800,step*2),
                ('facet','base',0,290,540,half),('facet','base',1440,520,560,step),
                ('field','accent',90,20,500,0),('facet','accent',1320,50,600,step),
                ('field','accent',1410,760,680,0),('facet','accent',-25,705,590,half),
                ('branch','accent',1240,280,460,step),('branch','accent',710,875,500,step*2),
                ('branch','base',90,20,400,half),('branch','base',1410,760,500,step),
            ],
            'cross':[
                ('facet','structure',300,110,780,step),('facet','quiet',1140,700,780,step*3),
                ('facet','base',0,280,550,0),('facet','base',1440,530,550,step),
                ('field','accent',100,25,510,0),('facet','accent',1315,50,600,step),
                ('field','accent',1405,760,700,0),('facet','accent',-30,700,590,half),
                ('branch','accent',1230,275,470,step),('branch','accent',715,870,500,step),
                ('branch','base',100,25,410,half),('branch','base',1405,760,510,step),
            ],
        }
        items = common_underlay + family_frames[n]
    elif k=='rhythm':
        items=[]
        for i in range(4):
            ux=180+i*360; uy=160+(i%2)*490
            items.append(('contour','quiet',ux,uy,620,i*step))
        dx,dy,stagger={
            'pinwheel':(300,260,150),
            'asterisk':(288,255,144),
            'triskelion':(310,265,155),
            'path':(320,250,160),
            'junction':(305,270,152),
            'cross':(295,260,147.5),
        }[n]
        for row in range(-1,4):
            for col in range(-1,6):
                x=col*dx+((row%2)*stagger)+50; y=row*dy+65
                idx=(row*3+col)%order; r=idx*step
                scale_mod=1.0+0.08*((row+col)%3-1)
                items.append(('field','quiet',x,y,330*scale_mod,0))
                if (row+col)%2==0:
                    items.append(('contour','structure',x,y,345*scale_mod,r))
                facet_role='base' if (row+col)%3==0 else ('layer' if (row+col)%3==1 else 'structure')
                items.append(('facet',facet_role,x-20,y-10,295*scale_mod,r))
                if (row*2+col)%3==0:
                    items.append(('branch','accent',x+104,y+44,300*scale_mod,r+half))
                elif (row+col*2)%5==0:
                    items.append(('branch','layer',x-64,y+36,155,r))
    else:
        items=[]
        for row in range(-1,5):
            for col in range(-1,8):
                x=col*230+((row%2)*115)+15; y=row*200+45
                r=((row+col)%order)*step
                items.append(('contour','structure',x,y,330,0))
                if (row-col)%3==0:
                    items.append(('contour','quiet',x,y,220,half))
                if (row+col)%4==0:
                    items.append(('facet','quiet',x,y,255,step*(col%order)))
                if col-row in (1,2) and (row+col)%2==1:
                    items.append(('branch','layer',x+24,y-12,165,r))
                elif (row*3+col)%7==0:
                    items.append(('branch','structure',x-20,y+16,145,r+half))
        items.extend([
            ('facet','layer',135,690,310,0),
            ('facet','layer',1305,120,290,step),
            ('branch','accent',120,695,320,0),
            ('branch','accent',1310,115,295,step),
        ])
    rendered = []
    p_idx = 0
    for kind, role, x, y, size, r in items:
        el = at(n, kind, p[role], x, y, size, r)
        # Wrap selected branch/facet elements as natural floating particles if they respect quiet-zone buffers
        if kind in ('branch', 'facet') and role in ('accent', 'layer', 'base') and is_outside_quiet_zone(x, y, size, k):
            if k in ('architecture', 'lattice') or (k == 'rhythm' and kind == 'branch'):
                el = wrap_as_particle(el, x, y, p_idx)
                p_idx += 1
        rendered.append(el)
    body = f'<g id="play" class="pattern-root">{"".join(rendered)}</g>'
    return body, build_particle_css()


def motion(n,p):
    step=C['symbols'][n]['hoverRotationDeg']; name=G['families'][n]['motion']; ease=G['motion']['easing']; duration=G['motion']['durationMs']
    # Each motion uses independent fragments, not the canonical mark. End state is static.
    settings={
      'pinwheel': ((-45,25,-90),(30,-10,0)),
      'asterisk': ((-110,100,0),(110,-90,0)),
      'triskelion': ((-35,40,-120),(30,-25,120)),
      'path': ((-150,-40,0),(140,40,0)),
      'junction': ((90,0,0),(-90,-60,0)),
      'cross': ((-125,-95,0),(125,95,0))
    }
    (x1,y1,r1),(x2,y2,r2)=settings[n]
    css=f'''<style>@media (prefers-reduced-motion: no-preference) {{
#play:target .part-a {{animation: a {duration}ms {ease} 1 backwards;}}
#play:target .part-b {{animation: b {duration}ms {ease} 1 backwards;}}
@keyframes a {{from {{opacity:.3;transform:translate({x1}px,{y1}px) rotate({r1}deg);}} to {{opacity:1;transform:translate(0,0) rotate(0deg);}}}}
@keyframes b {{from {{opacity:.3;transform:translate({x2}px,{y2}px) rotate({r2}deg);}} to {{opacity:1;transform:translate(0,0) rotate(0deg);}}}}
}} .part-a,.part-b {{transform-box:fill-box;transform-origin:center;}}</style>'''
    body=at(n,'contour',p['layer'],360,240,420)+at(n,'field',p['quiet'],360,240,382)
    body+=f'<g id="play"><g class="part-a">{at(n,"facet",p["base"],235,270,400,0)}</g><g class="part-b">{at(n,"branch",p["accent"],485,205,410,step)}</g></g>'
    return body,css


assets=[]
def save(n,t,kind,key,content):
    path=f'graphics/{t}/{n}/{kind}/{key}.svg'
    dest=out/path; dest.parent.mkdir(parents=True,exist_ok=True); dest.write_text(content,encoding='utf-8')
    mode='dark' if t.endswith('dark') else 'light'
    hc_path=f'graphics/hc-{mode}/{n}/{kind}/{key}.svg'
    assets.append({'family':n,'theme':t,'kind':kind,'name':key,'path':path,'hc_path':hc_path,'sha256':hashlib.sha256(content.encode()).hexdigest(),'size':G['sizes'][kind]})

for n in N:
    for t in G['themes']:
        p=palette(n,t)
        for kind,keys in [('primitive',G['primitives']),('module',G['modules']),('pattern',G['patterns']),('motion',[G['families'][n]['motion']])]:
            w,h=G['sizes'][kind]
            for key in keys:
                css=''; bg=p['surface']
                if kind=='primitive':
                    body=shape(n,key,p['accent'] if key=='branch' else p['base']); bg=None
                elif kind=='module': body=module(n,key,p)
                elif kind=='pattern': body,css=pattern(n,key,p)
                else: body,css=motion(n,p)
                save(n,t,kind,key,svg(w,h,f'{n.title()} / {key} / {t} (decorative)',body,bg,css))

manifest={'version':G['version'],'canonical_sha256':hashlib.sha256((root/'canonical-geometry.json').read_bytes()).hexdigest(),'tokens_sha256':hashlib.sha256((root/'tokens.json').read_bytes()).hexdigest(),'assets':assets}
(out/'graphics'/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print(f'Generated {len(assets)} decorative SVGs; canonical files untouched.')
