"""Controls / High Scores back navigation. Usage: python3 tasks/menu-back-qa.py <url>"""
import sys
from playwright.sync_api import sync_playwright
U=sys.argv[1]; ORIGIN='https://example.com/'; bad=0
SIZES=[('iPhone landscape',750,340),('iPhone portrait',390,664),('small landscape',568,300),('Duo open landscape',951,585),('Duo open portrait',669,867),('Duo closed',382,580),('Duo closed landscape',594,368),('iPad',1180,820)]
def check(n,ok):
    global bad
    if not ok: bad+=1
    print('PASS' if ok else 'FAIL',n,flush=True)
with sync_playwright() as p:
  for eng in ('webkit','chromium'):
    b=getattr(p,eng).launch()
    for name,w,h in SIZES:
      c=b.new_context(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,user_agent=p.devices['iPhone 14']['user_agent'])
      c.add_init_script("try{localStorage.setItem('rs_no_track','1')}catch(e){}")
      g=c.new_page(); errs=[]; g.on('pageerror',lambda e:errs.append(str(e))); g.goto(ORIGIN); g.goto(U); g.wait_for_timeout(1200)
      S=lambda: g.evaluate('game.state')
      def tap(x,y): g.touchscreen.tap(x,y); g.wait_for_timeout(350)
      menu=lambda i: tap(w/2,h*.52+30*i)
      menu(2); ok=S()=='controls'; g.screenshot(path=f'/tmp/ctl_{eng}_{w}x{h}.png')
      L=g.evaluate('controlsLayout()'); fits=L['startY']+14*L['rowH']+6<h-18
      tap(L['back']['x']+58,L['back']['y']+22); ok=ok and S()=='title'
      menu(2); tap(w/2,L['startY']+14*L['rowH']); ok=ok and S()=='title'          # BACK row
      menu(2); tap(w/2,L['startY']+4*L['rowH']); ok=ok and S()=='controls' and not g.evaluate('controlsMenu.remapping') # no stuck remap
      g.go_back(); g.wait_for_timeout(500); ok=ok and g.url==U and S()=='title'     # browser Back
      menu(1); ok=ok and S()=='view_scores'; g.go_back(); g.wait_for_timeout(500); ok=ok and g.url==U and S()=='title'
      menu(1); tap(w/2,h/2); ok=ok and S()=='title'
      tap2=[menu(2),tap(70,32)]; menu(0); ok=ok and S()=='playing'                    # game still starts
      g.evaluate("game.state='title';game.attractPhase=0;0"); g.go_back(); g.wait_for_timeout(500); left=g.url==ORIGIN # no trap
      check(f'{eng} {name} {w}x{h} nav={ok} fits={fits} title Back leaves={left} {errs}',ok and fits and left and not errs); c.close()
    # desktop keyboard + mouse
    c=b.new_context(viewport={'width':1280,'height':720}); c.add_init_script("try{localStorage.setItem('rs_no_track','1')}catch(e){}"); g=c.new_page(); errs=[]; g.on('pageerror',lambda e:errs.append(str(e))); g.goto(ORIGIN); g.goto(U); g.wait_for_timeout(1000)
    S=lambda: g.evaluate('game.state'); K=lambda k:(g.keyboard.press(k),g.wait_for_timeout(250))
    K('ArrowDown');K('ArrowDown');K('Enter'); a=S()=='controls'; K('ArrowUp');K('ArrowUp');K('ArrowUp'); sel=g.evaluate('controlsMenu.items[controlsMenu.selection].label')
    g.evaluate('controlsMenu.selection=14;0'); K('Enter'); check(f'{eng} keyboard Enter on BACK',a and S()=='title')
    K('Enter'); K('Escape'); check(f'{eng} keyboard Escape',S()=='title')
    K('Enter'); g.mouse.click(640,90+9*24); g.wait_for_timeout(200); r=g.evaluate('[controlsMenu.remapping,controlsMenu.remapTarget]'); K('KeyJ'); k=g.evaluate('binds.dash.key')
    g.mouse.click(640,90+13*24); g.wait_for_timeout(200); d=g.evaluate('binds.dash.key===defaultBinds.dash.key'); g.mouse.click(640,90+14*24); g.wait_for_timeout(300)
    check(f'{eng} mouse remap {r} {k} reset={d} back={S()} {errs}',r==[True,'dash'] and k=='KeyJ' and d and S()=='title' and not errs)
    K('Enter'); g.go_back(); g.wait_for_timeout(400); x=S()=='title'; g.go_forward(); g.wait_for_timeout(400); y=S()=='controls'; g.go_back(); g.wait_for_timeout(400); check(f'{eng} Back/Forward/Back',x and y and S()=='title' and g.url==U)
    b.close()
sys.exit(bad>0)
