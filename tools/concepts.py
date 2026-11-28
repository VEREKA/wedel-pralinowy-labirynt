import asyncio
from playwright.async_api import async_playwright
OUT='/home/claude/figma/'
JS=r'''
() => {
 document.documentElement.style.background='transparent'; document.body.style.background='transparent';
 document.getElementById('stage').style.display='none';
 const wrap=document.createElement('div'); wrap.id='cw'; wrap.style.cssText='position:absolute;left:0;top:0;display:flex;flex-wrap:wrap;gap:0;width:3000px'; document.body.appendChild(wrap);
 const g=__game, C=Game.consts, X0=C.OX+C.T/2, Y0=C.OY+C.T/2;
 const items=[];
 function cv(name,w,h,k,dy,fn){ const c=document.createElement('canvas'); c.width=w;c.height=h;c.id=name; wrap.appendChild(c); const x=c.getContext('2d'); x.setTransform(k,0,0,k,w/2-k*X0,h/2-k*Y0+dy*k); fn(x); items.push(name); }
 const saved={hero:g.hero,player:g.player,state:g.state,frightT:g.frightT,inputDir:null};
 g.state='preview'; g.inputDir=null; g.t=1.3;
 HEROES.forEach((h,i)=>{ [0,0.5,1].forEach(m=>{ cv('hero_'+h.id+'_'+Math.round(m*100),420,420,5,0,(x)=>{ g.hero=h; g.frightT=0; g.player={x:0,y:0,dir:{x:1,y:0},face:{x:1,y:0},moving:true,mouth:m,dead:0}; g.drawPlayer(x); }); });
   cv('hero_'+h.id+'_power',760,760,5,0,(x)=>{ g.hero=h; g.frightT=5; g.player={x:0,y:0,dir:{x:1,y:0},face:{x:1,y:0},moving:true,mouth:0.6,dead:0}; g.drawPlayer(x); }); });
 ENEMIES.forEach((e,i)=>{ cv('enemy_'+e.id,360,420,4,8,(x)=>{ g.frightT=0; g.drawGhost(x,{def:e,idx:i,x:0,y:0,dir:{x:0,y:1},state:'active',fright:false,bob:0}); });});
 cv('enemy_fright',360,420,4,8,(x)=>{ g.frightT=5; g.drawGhost(x,{def:ENEMIES[0],idx:0,x:0,y:0,dir:{x:0,y:1},state:'active',fright:true,bob:0}); });
 g.frightT=0;
 return items;
}
'''
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=await b.new_page(viewport={'width':3000,'height':3000})
        await pg.goto('file:///home/claude/wedel-pralinowy-labirynt/index.html'); await pg.wait_for_timeout(1500)
        items=await pg.evaluate(JS)
        for n in items:
            await pg.locator('#'+n).screenshot(path=OUT+n+'.png', omit_background=True)
        print(len(items))
        await b.close()
asyncio.run(main())
