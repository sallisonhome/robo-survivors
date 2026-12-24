import sys
from playwright.sync_api import sync_playwright
URL=sys.argv[1]
SIZES=[('Duo inner landscape',951,585),('Duo inner land. large',951,620),('Duo full screen',951,669),('Duo inner portrait',669,867),('Duo outer portrait',382,580),('Duo outer landscape',594,368),('iPhone 14 landscape',844,390),('iPhone 14 portrait',390,664),('iPad landscape',1180,820)]
with sync_playwright() as p:
  b=p.chromium.launch()
  for name,w,h in SIZES:
    ctx=b.new_context(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,device_scale_factor=2,user_agent=p.devices['iPhone 14']['user_agent'])
    ctx.add_init_script("try{localStorage.setItem('rs_no_track','1')}catch(e){}")
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.goto(URL); pg.wait_for_timeout(900)
    cdp=ctx.new_cdp_session(pg)
    def touch(t,pts): cdp.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':[{'x':x,'y':y,'id':i} for i,x,y in pts]})
    def reset(): pg.evaluate("startGame();game.player.iframes=9999;game.enemies.length=0;game.waveAnnounce=0;0")
    g=pg.evaluate("({d:Touch.dashBtn,b:Touch.bombBtn,s:Touch.rightStickHome||{x:game.width-120,y:game.height-140},r:Touch.stickRadius,br:Touch.buttonSize})")
    s,d=g['s'],g['d']; gap=((s['x']-d['x'])**2+(s['y']-d['y'])**2)**.5
    # A: thumb lands on the centre of the drawn aim stick
    reset(); touch('touchStart',[(1,s['x'],s['y'])]); pg.wait_for_timeout(80)
    A=pg.evaluate("[Touch.rightStick.active,game.player.dashCooldown>0]"); touch('touchEnd',[])
    # B: fresh tap on DASH while moving with left thumb
    reset(); touch('touchStart',[(1,120,h-140)]); touch('touchMove',[(1,170,h-140)]); touch('touchStart',[(1,170,h-140),(2,d['x'],d['y'])]); pg.wait_for_timeout(80)
    B=pg.evaluate("game.player.dashCooldown>0"); touch('touchEnd',[])
    # D: reported sequence - rest thumb on stick, aim, lift, then press DASH
    reset(); touch('touchStart',[(1,s['x'],s['y'])]); touch('touchMove',[(1,s['x']-40,s['y'])]); pg.wait_for_timeout(350); touch('touchEnd',[])
    before=pg.evaluate("game.player.dashCooldown"); touch('touchStart',[(1,d['x'],d['y'])]); pg.wait_for_timeout(80)
    D=before==0 and pg.evaluate("game.player.dashCooldown>0"); touch('touchEnd',[])
    reset(); pg.evaluate("game.smartBombs=2;0"); touch('touchStart',[(1,g['b']['x'],g['b']['y'])]); pg.wait_for_timeout(80); E=pg.evaluate("[game.smartBombs===1,game.player.dashCooldown===0]"); touch('touchEnd',[])
    # C: aiming thumb (stick already held) slides onto DASH
    reset(); x0,y0=w*0.72,h-90; touch('touchStart',[(1,x0,y0)]); pg.wait_for_timeout(40)
    for k in range(1,9): touch('touchMove',[(1,x0+(d['x']-x0)*k/8,y0+(d['y']-y0)*k/8)]); pg.wait_for_timeout(16)
    pg.wait_for_timeout(60); C=pg.evaluate("game.player.dashCooldown>0"); touch('touchEnd',[])
    print(f"{name:22} {w}x{h} centre gap {gap:5.0f} drawn radii {g['r']+g['br']:4.0f} hit {g['br']*1.5:3.0f} overlap={gap<g['r']+g['br']} | stick-centre: aim={A[0]} dashFired={A[1]} | tap DASH={B} | aim-then-DASH={D} | BOMB={E} | dash=({d['x']:.0f},{d['y']:.0f}) bomb=({g['b']['x']:.0f},{g['b']['y']:.0f}) {errs}")
    if name in('Duo inner landscape','Duo inner portrait','iPad landscape','iPhone 14 landscape'): reset(); pg.wait_for_timeout(400); pg.screenshot(path=f'/tmp/{sys.argv[2]}_{w}x{h}.png')
    ctx.close()
  b.close()
