from PIL import Image, ImageDraw, ImageFilter
import numpy as np, json, shutil, glob
OUT='/home/claude/wedel-game/assets/img/'
R='/home/claude/render/'
im=Image.open(R+'pralinki_full.png').convert('RGBA'); s=3000/918
def ball(name,x,y,r,size=256,trim=0.965):
    X,Y,Rr=x*s,y*s,r*s*trim
    c=im.crop((int(X-Rr),int(Y-Rr),int(X+Rr),int(Y+Rr))).resize((size,size),Image.LANCZOS)
    m=Image.new('L',(size*4,size*4),0); ImageDraw.Draw(m).ellipse((4,4,size*4-4,size*4-4),fill=255)
    m=m.resize((size,size),Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.6))
    a=np.array(c); a[...,3]=np.minimum(a[...,3],np.array(m)); Image.fromarray(a).save(OUT+name+'.png')
# enemies
ball('enemy_wisnia',292,737,113); ball('enemy_malina',763,853,128); ball('enemy_porzeczka',675,620,130); ball('enemy_marakuja',620,370,130)
# heroes
ball('hero_karmel',430,560,128); ball('hero_wstazka',553,128,128); ball('hero_paski',535,810,130)
# power-up pyramid
p=im.copy(); p=p.crop(p.getbbox()); p.thumbnail((420,420),Image.LANCZOS); p.save(OUT+'powerup.png')
# menu grid -> praline cells via connected components
g=Image.open(R+'ex/str0_427.png').convert('RGBA'); A=np.array(g)[...,3]>40
from scipy import ndimage
lab,n=ndimage.label(ndimage.binary_dilation(A,iterations=6))
objs=ndimage.find_objects(lab); boxes=[]
for i,sl in enumerate(objs):
    h=sl[0].stop-sl[0].start; w=sl[1].stop-sl[1].start
    if h>60 and w>60: boxes.append((sl[0].start,sl[1].start,sl[0].stop,sl[1].stop))
boxes.sort(key=lambda b:(round(b[0]/150),b[1]))
print(len(boxes))
names=['wisnia','orzech_laskowy','pieczone_jablko','malina','pistacja','kokos','mocna_kawa','porzeczka_karmel','likier','ekstra_gorzka','marakuja','orzech_wloski','chili','mleczna_migdaly','nugat','marcepan_pistacja','francuska_karmelowa','malina_wanilia','usta','rozana','dubajska']
for (y0,x0,y1,x1),nm in zip(boxes,names):
    c=g.crop((x0,y0,x1,y1)); w,h=c.size; S=max(w,h); sq=Image.new('RGBA',(S,S)); sq.alpha_composite(c,((S-w)//2,(S-h)//2)); sq=sq.resize((96,96),Image.LANCZOS); sq.save(OUT+'dot_'+nm+'.png')
# bonus
for src,dst in [('ex/str0_431.png','bonus_krem.png'),('ex/str0_429.png','seal_gold.png')]:
    b=Image.open(R+src).convert('RGBA'); b=b.crop(b.getbbox()); b.thumbnail((240,240),Image.LANCZOS); b.save(OUT+dst)
# 170 seal
L=Image.open('/mnt/user-data/uploads/Katalog pralinowy 2026/Links/170L_Obszar roboczy 1.png').convert('RGBA'); L=L.crop(L.getbbox()); L.thumbnail((640,640),Image.LANCZOS); L.save(OUT+'seal_170.png')
# white E.Wedel script from seal
L0=Image.open('/mnt/user-data/uploads/Katalog pralinowy 2026/Links/170L_Obszar roboczy 1.png').convert('RGB').crop((900,1860,1770,2370))
a=np.array(L0).astype(float); lum=a.mean(axis=2); mn=a.min(axis=2)
alpha=np.clip((mn-70)/(250-70),0,1)*255
o=np.zeros((*lum.shape,4),np.uint8); o[...,:3]=255; o[...,3]=alpha.astype(np.uint8)
lg=Image.fromarray(o); lg=lg.crop(lg.getbbox()); lg.save(OUT+'logo_wedel_white.png'); print('logo',lg.size)
# box photo for start screen
b=Image.open(R+'g2.png').convert('RGBA'); b=b.crop(b.getbbox()); b.thumbnail((700,700)); b.save(OUT+'bombonierka.png')
