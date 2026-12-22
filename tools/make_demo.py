#!/usr/bin/env python3
"""Render TV Launcher preview + demo video mockups at the app's exact
design-system proportions (960x540dp canvas rendered at 2x = 1920x1080).
Fonts/padding/icons mirror Design.kt. Uses only our bundled posters/clips.
"""
import math, os, subprocess, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "app/src/main/assets/featured")
OUT = os.path.join(ROOT, "docs/demo-frames")
os.makedirs(OUT, exist_ok=True)
W, H = 1920, 1080
S = 2  # px per dp

def font(size_sp, bold=False):
    name = "LiberationSans-Bold.ttf" if bold else "LiberationSans-Regular.ttf"
    return ImageFont.truetype(f"/usr/share/fonts/truetype/liberation/{name}", int(size_sp * S))

# type scale (sp, mirrors Design.Style)
DISPLAY, HEADLINE, OVERLAY = font(28, True), font(22, True), font(24, True)
TITLE, BODY, SMALL, CAPTION = font(17, True), font(14, True), font(13), font(12)
TILE_LABEL, SETTINGS, SETTINGS_V = font(13, True), font(15, True), font(13)
CC, CC_SUB, CLOCK = font(14, True), font(11.5), font(15, True)
WHITE, SEC, TER = (255,255,255,255), (255,255,255,184), (255,255,255,140)
DARK = (17,17,22,255)

def poster(name, blur=0, darken=0):
    img = Image.open(os.path.join(ASSETS, name)).convert("RGB")
    scale = max(W / img.width, H / img.height)
    img = img.resize((int(img.width*scale), int(img.height*scale)), Image.LANCZOS)
    x, y = (img.width-W)//2, (img.height-H)//2
    img = img.crop((x, y, x+W, y+H))
    if blur: img = img.filter(ImageFilter.GaussianBlur(blur))
    if darken:
        img = Image.blend(img, Image.new("RGB", (W,H), (5,6,10)), darken)
    return img.convert("RGBA")

def rr(d, box, r, fill=None, outline=None, width=1):
    d.rounded_rectangle(box, radius=r, fill=fill, outline=outline, width=width)

def glass(d, box, r, dark=False):
    # PIL replaces alpha instead of compositing, so use pre-blended solids
    rr(d, box, r, fill=(28,30,38,255) if dark else (96,102,112,255),
       outline=(200,205,215,255), width=2)

def text(d, xy, s, f, fill=WHITE, anchor="la"):
    d.text(xy, s, font=f, fill=fill, anchor=anchor)

# --- drawn icons (same 24-unit grid / stroke as IconView) ---
def icon(d, kind, cx, cy, size, color=WHITE):
    u = size/24.0; wdt = max(2, min(7, int(1.9*u)))
    def P(x,y): return (cx+(x-12)*u, cy+(y-12)*u)
    def line(a,b): d.line([P(*a),P(*b)], fill=color, width=wdt)
    def circ(x,y,r,fill=False):
        box=[P(x-r,y-r),P(x+r,y+r)]
        d.ellipse(box, fill=color if fill else None, outline=None if fill else color, width=wdt)
    def arc(box,start,end): d.arc([P(box[0],box[1]),P(box[2],box[3])],start,end,fill=color,width=wdt)
    def poly(pts,fill=False,close=False):
        pp=[P(*p) for p in pts]
        if fill: d.polygon(pp, fill=color)
        else: d.line(pp+([pp[0]] if close else []), fill=color, width=wdt, joint="curve")
    def rrect(x1,y1,x2,y2,r,fill=False):
        d.rounded_rectangle([P(x1,y1),P(x2,y2)], radius=r*u,
                            fill=color if fill else None, outline=None if fill else color, width=wdt)
    if kind=="search": circ(10.5,10.5,6.5); line((15.4,15.4),(20.5,20.5))
    elif kind=="gear":
        circ(12,12,3.2)
        for i in range(8):
            a=math.radians(i*45)
            line((12+5.4*math.cos(a),12+5.4*math.sin(a)),(12+8.6*math.cos(a),12+8.6*math.sin(a)))
    elif kind=="play": poly([(8,5.5),(19,12),(8,18.5)],fill=True)
    elif kind=="pause":
        rrect(7,5.5,10,18.5,1,True); rrect(14,5.5,17,18.5,1,True)
    elif kind=="wifi":
        arc((4,5,20,21),215,325); arc((7,8,17,18),215,325); circ(12,16.8,1.5,True)
    elif kind=="moon": arc((4.5,3.5,19.5,18.5),55,305); arc((9,2,22,15),125,270)
    elif kind=="audio":
        arc((4.5,5,19.5,20),180,360); rrect(3.5,12.5,7,19,1.6,True); rrect(17,12.5,20.5,19,1.6,True)
    elif kind=="timer":
        circ(12,13,7.5); line((12,9.5),(12,13)); line((12,13),(15,15))
        line((9.5,2.8),(14.5,2.8)); line((12,2.8),(12,5.5))
    elif kind=="power":
        line((12,3.5),(12,11)); arc((5.5,5.5,18.5,18.5),-55,235)
    elif kind=="gamepad":
        rrect(3,8,21,17.5,4.5); line((7.5,11),(7.5,14.5)); line((5.8,12.8),(9.2,12.8))
        circ(16.2,11.4,1.1,True); circ(18.6,13.8,1.1,True)
    elif kind=="access":
        circ(12,4.6,1.9,True); line((5,8.6),(19,8.6)); line((12,8.6),(12,14.5))
        line((12,14.5),(8.8,20.5)); line((12,14.5),(15.2,20.5))
    elif kind=="tv":
        rrect(3,5.5,21,16.5,2); line((9,20),(15,20)); line((12,16.5),(12,20))
    elif kind=="switcher": rrect(3.5,7,14.5,18,2); rrect(9.5,3.5,20.5,14.5,2)
    elif kind=="sparkles":
        poly([(11,3.5),(12.8,9.2),(18.5,11),(12.8,12.8),(11,18.5),(9.2,12.8),(3.5,11),(9.2,9.2)],close=True)
        circ(18.6,17.8,1.3,True)
    elif kind=="chevron": poly([(9,5),(16,12),(9,19)])
    elif kind=="chevron_up": poly([(5,15),(12,8),(19,15)])
    elif kind=="plus": line((12,5),(12,19)); line((5,12),(19,12))
    elif kind=="folder": poly([(3.5,7),(9.5,7),(11.5,9.5),(20.5,9.5),(20.5,18.5),(3.5,18.5)],close=True)
    elif kind=="home":
        poly([(4,11),(12,4),(20,11)]); poly([(6.5,9.5),(6.5,19.5),(17.5,19.5),(17.5,9.5)])
    elif kind=="speaker":
        poly([(4,10),(8,10),(13.5,5.5),(13.5,18.5),(8,14),(4,14)],fill=True)
        arc((13,8.5,20,15.5),-55,55); arc((15.5,6,22.5,18),-55,55)
    elif kind=="mic":
        rrect(9.5,3,14.5,13.5,2.5); arc((6,8,18,20),0,180); line((12,18.5),(12,21))
    elif kind=="sliders":
        line((4,8),(20,8)); line((4,16),(20,16)); circ(15.5,8,2.6,True); circ(8.5,16,2.6,True)

APPS = [("Prime Video",(0,168,225)),("Netflix",(20,20,24)),("YouTube",(210,30,35)),
        ("Disney+",(16,32,96)),("Spotify",(20,160,80)),("Settings",(52,52,60)),
        ("Hotstar",(24,40,110)),("Zee5",(90,30,140)),("Sony LIV",(30,30,80)),
        ("JioCinema",(200,40,90)),("Apple TV",(10,10,14)),("Plex",(40,40,44))]

# geometry (px = dp*2)
MARGIN, EDGE, GAP = 40, 80, 48
TILE_W = (W - EDGE*2 - GAP*5)/6; TILE_H = TILE_W*9/16

def tile(d, x, y, name, color, focused=False, gear=False):
    if focused:
        cx, cy = x+TILE_W/2, y+TILE_H/2
        w2, h2 = TILE_W*1.10, TILE_H*1.10
        x, y = cx-w2/2, cy-h2/2
        rr(d,[x-6,y-6,x+w2+6,y+h2+6],24,fill=(0,0,0,110))
        rr(d,[x,y,x+w2,y+h2],18,fill=color+(255,),outline=WHITE,width=4)
        tw, th = w2, h2
    else:
        rr(d,[x,y,x+TILE_W,y+TILE_H],18,fill=color+(255,))
        tw, th = TILE_W, TILE_H
    if gear:
        icon(d,"gear",x+tw/2,y+th/2-14,64)
        text(d,(x+tw/2,y+th-34),name,CAPTION,anchor="ma")
    else:
        text(d,(x+tw/2,y+th/2),name,TITLE,anchor="mm")

def top_bar(d, clock="8:02 PM"):
    glass(d,[MARGIN,40,MARGIN+68,108],34,dark=True)
    icon(d,"search",MARGIN+34,74,38)
    tw = d.textlength(clock,font=CLOCK)
    pill_w = tw + 32 + 56 + 20
    x = W-MARGIN-pill_w
    glass(d,[x,40,x+pill_w,108],34,dark=True)
    text(d,(x+32,74),clock,CLOCK,anchor="lm")
    d.ellipse([x+pill_w-66,46,x+pill_w-10,102],fill=(10,132,255,255))
    text(d,(x+pill_w-38,74),"S",font(15,True),anchor="mm")

def dock(d, y, focus=1):
    glass(d,[MARGIN,y,W-MARGIN,y+32+TILE_H+32],36)
    for i in range(6):
        name,color = APPS[i]
        tile(d, EDGE+i*(TILE_W+GAP), y+32, name, color, focused=(i==focus), gear=(name=="Settings"))

def home_ui(d, with_title=True):
    top_bar(d)
    if with_title:
        text(d,(EDGE,560),"Sintel",DISPLAY)
        d.polygon([(EDGE+14,632),(EDGE+19,646),(EDGE+34,646),(EDGE+22,655),(EDGE+27,670),(EDGE+14,661),(EDGE+1,670),(EDGE+6,655),(EDGE-6,646),(EDGE+9,646)],fill=WHITE)
        text(d,(EDGE+44,632),"7.8  ·  2010  ·  Fantasy  ·  15 min",BODY,SEC)
        # Play pill
        rr(d,[EDGE,676,EDGE+150,724],24,fill=WHITE)
        icon(d,"play",EDGE+40,700,32,DARK)
        text(d,(EDGE+68,700),"Play",BODY,DARK,anchor="lm")
        for i in range(6):
            cx = EDGE+190+i*30
            if i==1: rr(d,[cx-4,694,cx+36,706],6,fill=WHITE)
            else: d.ellipse([cx,694,cx+12,706],fill=(255,255,255,110))
        icon(d,"chevron_up",W/2-118,764,28,SEC)
        text(d,(W/2-96,764),"Press Up for full screen",CAPTION,SEC,anchor="lm")
    dock(d, 792)
    text(d,(W/2,1036),"Netflix",TILE_LABEL,anchor="ma")

def caption(img, label):
    d = ImageDraw.Draw(img)
    tw = d.textlength(label, font=SMALL)
    x = (W-tw)/2
    rr(d,[x-24,H-64,x+tw+24,H-16],24,fill=(10,10,14,170),outline=(255,255,255,70),width=2)
    text(d,(W/2,H-40),label,SMALL,anchor="mm")
    return img

def save(img, name):
    img.convert("RGB").save(os.path.join(OUT,name))
    return name

frames = []
# 1 title
img = poster("sintel.jpg", blur=6, darken=0.45); d = ImageDraw.Draw(img)
text(d,(W/2,470),"TV Launcher",font(44,True),anchor="mm")
text(d,(W/2,552),"Apple TV-style home for Fire TV  ·  v2.1",TITLE,SEC,anchor="mm")
frames.append(save(caption(img,"TV Launcher"),"01-title.png"))
# 2 home poster
img = poster("sintel.jpg"); d = ImageDraw.Draw(img); home_ui(d)
img.convert("RGB").save(os.path.join(ROOT,"docs/preview.png"))
frames.append(save(caption(img,"Home — Top Shelf + Liquid Glass Dock"),"02-home.png"))
# 3 home overlay (transparent) for real clip composite
ov = Image.new("RGBA",(W,H),(0,0,0,0)); d = ImageDraw.Draw(ov); home_ui(d)
ov.save(os.path.join(OUT,"home-overlay.png"))
# 4 grid scrolled
img = poster("sintel.jpg", blur=28, darken=0.25); d = ImageDraw.Draw(img)
dock(d, 64, focus=5)
for r in range(3):
    y = 64+32+TILE_H+32+72 + r*(TILE_H+32+40)
    for c in range(6):
        idx = (r*6+c+6) % len(APPS)
        name,color = APPS[idx]
        tile(d, EDGE+c*(TILE_W+GAP), y, name, color, focused=(r==0 and c==2), gear=(name=="Settings"))
        if r==0 and c==2:
            text(d,(EDGE+c*(TILE_W+GAP)+TILE_W/2, y+TILE_H+22), name, TILE_LABEL, anchor="ma")
frames.append(save(caption(img,"App grid — columns align with the Dock"),"04-grid.png"))
# 5 long-press menu
img = poster("sintel.jpg", blur=10, darken=0.4); d = ImageDraw.Draw(img)
home_ui(d, with_title=False)
cx = W/2-330
glass(d,[cx,190,cx+660,890],24,dark=True)
text(d,(cx+48,232),"Netflix",TITLE)
items=[("Open","play"),("Remove from Dock","plus"),("Move Left in Dock","chevron"),
       ("Add to Folder…","folder"),("Hide App","search"),("App Info","sparkles"),("Delete App","power")]
for i,(label,ic) in enumerate(items):
    y=292+i*84
    if i==0: rr(d,[cx+20,y,cx+640,y+72],36,fill=WHITE)
    else: glass(d,[cx+20,y,cx+640,y+72],36)
    fg = DARK if i==0 else WHITE
    icon(d,ic,cx+72,y+36,40,fg)
    text(d,(cx+116,y+36),label,CC,fg,anchor="lm")
frames.append(save(caption(img,"Long-press menu"),"05-menu.png"))
# 6 control center
img = poster("sintel.jpg", darken=0.35); d = ImageDraw.Draw(img)
px = W-40-584
glass(d,[px,40,W-40,H-40],36,dark=True)
text(d,(px+36,92),"8:02 PM",HEADLINE)
d.ellipse([W-140,56,W-76,120],fill=(10,132,255,255)); text(d,(W-108,88),"S",font(15,True),anchor="mm")
rows=[("Sleep","power",None,104),("Wi-Fi","wifi","Connected",84),("Do Not Disturb","moon","Off",84),
      ("Audio","audio","Bluetooth",84),("Sleep Timer","timer","Off",84)]
y=138
for label,ic,sub,h in rows:
    if label=="Wi-Fi": rr(d,[px+36,y,W-76,y+h],h/2,fill=WHITE)
    else: glass(d,[px+36,y,W-76,y+h],h/2)
    fg = DARK if label=="Wi-Fi" else WHITE
    icon(d,ic,px+88,y+h/2,40,fg)
    text(d,(px+132,y+h/2-(16 if sub else 0)),label,CC,fg,anchor="lm")
    if sub: text(d,(px+132,y+h/2+24),sub,CC_SUB,(90,90,100,255) if label=="Wi-Fi" else SEC,anchor="lm")
    y+=h+14
for i,ic in enumerate(["gamepad","access","tv","switcher"]):
    cx=px+88+i*132
    glass(d,[cx-48,y,cx+48,y+96],48); icon(d,ic,cx,y+48,44)
y+=112
text(d,(px+36,y+10),"Volume",SMALL,SEC)
glass(d,[px+36,y+44,W-76,y+96],26)
icon(d,"speaker",px+76,y+70,36)
rr(d,[px+116,y+64,W-180,y+76],6,fill=(255,255,255,90))
rr(d,[px+116,y+64,px+360,y+76],6,fill=WHITE)
y+=124
for label,ic,sub in [("Screen Saver","sparkles","Start"),("Settings","gear","All settings")]:
    glass(d,[px+36,y,W-76,y+84],42)
    icon(d,ic,px+88,y+42,40); text(d,(px+132,y+26),label,CC,anchor="lm")
    text(d,(px+132,y+56),sub,CC_SUB,SEC,anchor="lm"); y+=100
frames.append(save(caption(img,"Control Center"),"06-control.png"))
# 7 search
img = poster("big-buck-bunny.jpg", blur=24, darken=0.35); d = ImageDraw.Draw(img)
text(d,(EDGE,56),"Search",OVERLAY)
glass(d,[EDGE,128,W-EDGE-120,216],24)
text(d,(EDGE+40,172),"net",TITLE,anchor="lm")
glass(d,[W-EDGE-96,128,W-EDGE,216],44,dark=True); icon(d,"mic",W-EDGE-48,172,44)
for c in range(6):
    name,color=APPS[c]
    tile(d,EDGE+c*(TILE_W+GAP),264,name,color,focused=(c==1),gear=(name=="Settings"))
    if c==1: text(d,(EDGE+c*(TILE_W+GAP)+TILE_W/2,264+TILE_H+22),name,TILE_LABEL,anchor="ma")
for r,row in enumerate(["ABCDEFGHIJ","KLMNOPQRST","UVWXYZ"]):
    y=560+r*96; x0=W/2-(len(row)*88)/2
    for i,ch in enumerate(row):
        cx=x0+i*88+40
        if ch=="N": d.ellipse([cx-40,y,cx+40,y+80],fill=WHITE); text(d,(cx,y+40),ch,TITLE,DARK,anchor="mm")
        else:
            glass(d,[cx-40,y,cx+40,y+80],40); text(d,(cx,y+40),ch,TITLE,anchor="mm")
frames.append(save(caption(img,"Search"),"07-search.png"))
# 8 settings
def settings_screen(title, rows, focus=0, gear=True):
    img = Image.new("RGBA",(W,H),(8,32,72,255)); d=ImageDraw.Draw(img)
    for i in range(H):
        t=i/H; d.line([(0,i),(W,i)],fill=(int(11+30*(1-t)),int(42+40*(1-t)),int(91+60*(1-t)),255))
    text(d,(W/2,44),title,OVERLAY,anchor="ma")
    rr(d,[300,300,636,636],56,fill=(110,110,120,255))
    icon(d,"gear",468,468,184,(245,247,252,255))
    text(d,(468,680),title,SMALL,SEC,anchor="ma")
    x=920; y=150
    for i,(label,val) in enumerate(rows):
        if i==focus: rr(d,[x,y,W-EDGE,y+80],40,fill=WHITE)
        else: glass(d,[x,y,W-EDGE,y+80],40)
        fg=DARK if i==focus else WHITE
        text(d,(x+40,y+40),label,SETTINGS,fg,anchor="lm")
        if val: text(d,(W-EDGE-70,y+40),val,SETTINGS_V,(90,90,100,255) if i==focus else SEC,anchor="rm")
        icon(d,"chevron",W-EDGE-36,y+40,32,(120,120,130,255) if i==focus else TER)
        y+=96
    return img
img = settings_screen("Settings",[(c,"") for c in
    ["Control Center","Appearance","Home Screen","Remote and Devices","Users and Accounts",
     "Picture","Gaming","Sound","Screen Saver"]],focus=3)
frames.append(save(caption(img,"Settings"),"08-settings.png"))
img = settings_screen("Remote and Devices",
    [("Home Button Service","On"),("Use TV Launcher for Home","On"),
     ("Switch to Fire TV Launcher",""),("Bluetooth Remotes & Devices",""),
     ("Fire TV System Settings","")],focus=2)
frames.append(save(caption(img,"Remote and Devices — switch back anytime"),"09-remote.png"))
# 10 profiles
img = poster("caminandes.jpg", blur=16, darken=0.4); d=ImageDraw.Draw(img)
text(d,(W/2,150),"Who's watching?",OVERLAY,anchor="ma")
for i,(name,col) in enumerate([("Sachi",(10,132,255)),("Family",(255,90,120)),("Kids",(60,200,120))]):
    cx=W/2+(i-1)*300
    d.ellipse([cx-84,330,cx+84,498],fill=col+(255,))
    if i==0: d.ellipse([cx-94,320,cx+94,508],outline=WHITE,width=5)
    text(d,(cx,414),name[0],HEADLINE,anchor="mm")
    text(d,(cx,540),name,BODY,anchor="ma")
cx=W/2+450
glass(d,[cx-84,330,cx+84,498],84,dark=True); icon(d,"plus",cx,414,60)
text(d,(cx,540),"Add Profile",BODY,anchor="ma")
frames.append(save(caption(img,"Profiles — each with its own Dock"),"10-profiles.png"))
# 11 sources
img = poster("tears-of-steel.jpg", blur=18, darken=0.45); d=ImageDraw.Draw(img)
text(d,(W/2,120),"Sources",OVERLAY,anchor="ma")
text(d,(W/2,196),"Fire TV sticks have no HDMI inputs — they plug into one.",BODY,SEC,anchor="ma")
for i,(label,ic) in enumerate([("TV Inputs","tv"),("Display & Sounds Settings","sparkles"),
                                ("Fire TV Settings","gear"),("Fire TV Home (Amazon Launcher)","home")]):
    y=300+i*116; x=W/2-380
    if i==0: rr(d,[x,y,x+760,y+92],46,fill=WHITE)
    else: glass(d,[x,y,x+760,y+92],46)
    fg=DARK if i==0 else WHITE
    icon(d,ic,x+64,y+46,40,fg); text(d,(x+112,y+46),label,CC,fg,anchor="lm")
frames.append(save(caption(img,"Sources"),"11-sources.png"))
# 12 screensaver / player posters (real clips composited in video step)
img = poster("caminandes.jpg"); d=ImageDraw.Draw(img)
text(d,(W/2,470),"8:02 PM",font(44),anchor="mm")
text(d,(W/2,560),"Caminandes: Llamigos",BODY,SEC,anchor="mm")
frames.append(save(caption(img,"Aerial Screen Saver"),"12-screensaver.png"))
img = poster("tears-of-steel.jpg"); d=ImageDraw.Draw(img)
text(d,(EDGE,48),"Tears of Steel",HEADLINE)
rr(d,[W/2-330,H-110,W/2+330,H-44],33,fill=(20,20,26,170),outline=(255,255,255,80),width=2)
icon(d,"pause",W/2-280,H-77,32)
text(d,(W/2-240,H-77),"OK  Pause / Play    •    Back  Return to launcher",SMALL,anchor="lm")
frames.append(save(caption(img,"Full-screen player with sound"),"13-player.png"))
# end card
img = poster("sintel.jpg", blur=8, darken=0.5); d=ImageDraw.Draw(img)
text(d,(W/2,470),"Press Home — you're back here",font(36,True),anchor="mm")
text(d,(W/2,552),"Switch to Fire TV Launcher anytime in Settings",TITLE,SEC,anchor="mm")
frames.append(save(caption(img,"TV Launcher v2.1"),"14-end.png"))

print("frames:", frames)
