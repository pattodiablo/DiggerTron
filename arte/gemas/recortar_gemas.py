from PIL import Image; import numpy as np, sys
from collections import deque
src=np.array(Image.open(sys.argv[1]).convert('RGB')).astype(float); outdir=sys.argv[2]
H,W=src.shape[:2]; cw=W/4; rh=H/5
HALO={14,16,18,19}; GBG=np.array([143,138,129.])
def flood(passable,h,w):
    ext=np.zeros((h,w),bool); q=deque()
    for x in range(w): q.append((x,0)); q.append((x,h-1))
    for y in range(h): q.append((0,y)); q.append((w-1,y))
    while q:
        x,y=q.popleft()
        if x<0 or y<0 or x>=w or y>=h or ext[y,x] or not passable[y,x]: continue
        ext[y,x]=True; q.extend([(x+1,y),(x-1,y),(x,y+1),(x,y-1)])
    return ext
def bfsdist(core,h,w,lim):
    d=np.full((h,w),99,int); q=deque()
    ys,xs=np.nonzero(core)
    for y,x in zip(ys,xs): d[y,x]=0; q.append((x,y))
    while q:
        x,y=q.popleft()
        if d[y,x]>=lim: continue
        for nx,ny in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
            if 0<=nx<w and 0<=ny<h and d[ny,nx]>d[y,x]+1: d[ny,nx]=d[y,x]+1; q.append((nx,ny))
    return d
for k in range(20):
    r,c=divmod(k,4)
    x0,x1=int(c*cw+4),int((c+1)*cw-4); y0=int(r*rh+4); y1=int(r*rh+rh*0.80)
    cell=src[y0:y1,x0:x1]; h,w=cell.shape[:2]
    if k in HALO: bg=GBG
    else: bg=np.median(np.concatenate([cell[0],cell[-1],cell[:,0],cell[:,-1]]),0)
    dist=np.sqrt(((cell-bg)**2).sum(2)); lum=cell.mean(2)
    if k in (14,16):
        ext=flood((lum>75)&(dist<(200 if k==14 else 110)),h,w)
        dd=bfsdist(~ext,h,w,14)
        a=np.where(ext,np.clip((dist-22)/70,0,1)*np.clip(1-dd/14,0,1),1.0)
    elif k in HALO:
        # núcleo: lo que está dentro del contorno oscuro; el halo se desvanece en ~14 px
        dark=lum<80
        def dil(m,n):
            for _ in range(n):
                m=m.copy(); m2=m.copy(); m2[1:]|=m[:-1]; m2[:-1]|=m[1:]; m2[:,1:]|=m[:,:-1]; m2[:,:-1]|=m[:,1:]; m=m2
            return m
        dk=dil(dark,3)
        core=~flood(~dk,h,w)
        core=(~dil(~core,2))|(core&dark)
        if core.sum()<4000 or core.sum()>0.6*h*w: core=~flood(dist<170,h,w)   # sin contorno oscuro: lo muy brillante
        # nucleo = mayor componente
        d=bfsdist(core,h,w,10)
        a=np.where(core,1.0,np.clip((dist-25)/90,0,1)*np.clip(1-d/10,0,1)*0.85)
    else:
        ext=flood((dist<38)&(lum>70),h,w)
        a=np.where(ext,0.0,1.0)
        # quita el filo claro de fondo pegado al borde
        nb=np.zeros((h,w),bool); nb[1:]|=ext[:-1]; nb[:-1]|=ext[1:]; nb[:,1:]|=ext[:,:-1]; nb[:,:-1]|=ext[:,1:]
        a[(a>0)&nb&(dist<70)]=0
    # quedarse solo con la mancha principal (quita basura del fondo)
    m=a>0.05; lab=np.zeros((h,w),int); best=(0,0); n=0
    for sy in range(h):
        for sx in range(w):
            if m[sy,sx] and not lab[sy,sx]:
                n+=1; q=deque([(sx,sy)]); lab[sy,sx]=n; cnt=0
                while q:
                    x,y=q.popleft(); cnt+=1
                    for nx,ny in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
                        if 0<=nx<w and 0<=ny<h and m[ny,nx] and not lab[ny,nx]: lab[ny,nx]=n; q.append((nx,ny))
                if cnt>best[1]: best=(n,cnt)
    a=np.where(lab==best[0],a,0)
    safe=np.maximum(a,1e-3)[...,None]
    col=np.where((a<1)[...,None], np.clip(bg+(cell-bg)/safe,0,255), cell)
    rgba=np.dstack([col,a*255]).astype('uint8')
    ys,xs=np.nonzero(a>0.04); rgba=rgba[ys.min():ys.max()+1, xs.min():xs.max()+1]
    Image.fromarray(rgba,'RGBA').save(f'{outdir}/gemArt{k}.png')
    print(k, rgba.shape[:2])
