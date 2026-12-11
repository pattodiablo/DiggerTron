from PIL import Image, ImageDraw, ImageEnhance
import numpy as np
src=Image.open('arte/ui/botones_sonido_pat.png').convert('RGBA')
S=4  # supersample del recorte
def cut(cx,cy,r,name,out=64):
    box=(cx-r,cy-r,cx+r,cy+r); c=src.crop(box)
    m=Image.new('L',(2*r*S,2*r*S),0); ImageDraw.Draw(m).ellipse((0,0,2*r*S-1,2*r*S-1),fill=255)
    c.putalpha(m.resize(c.size,Image.LANCZOS))
    on=c.resize((out,out),Image.LANCZOS)
    on.save(f'static/assets/ui/{name}_on.png')
    # silenciado: centro en gris oscuro + tachado rojo
    a=np.array(c).astype(float); h,w=a.shape[:2]
    yy,xx=np.mgrid[0:h,0:w]; d=np.hypot(xx-w/2,yy-h/2)/(w/2)
    g=a[...,:3].mean(2,keepdims=True); k=np.clip((0.80-d)/0.05,0,1)[...,None]
    a[...,:3]=a[...,:3]*(1-k)+(g*0.55)*k
    off=Image.fromarray(a.astype('uint8'),'RGBA')
    dr=ImageDraw.Draw(off); t=int(w*0.075)
    p=w*0.30
    dr.line((p,p,w-p,h-p),fill=(20,8,8,255),width=t+int(w*0.03))
    dr.line((p,p,w-p,h-p),fill=(255,90,75,255),width=t)
    off.resize((out,out),Image.LANCZOS).save(f'static/assets/ui/{name}_off.png')
cut(353,351,296,'btnMusic')
cut(1056,352,296,'btnSfx')
