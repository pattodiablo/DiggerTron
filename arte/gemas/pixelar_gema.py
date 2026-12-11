from PIL import Image; import numpy as np, sys
from collections import deque
a=np.array(Image.open(sys.argv[1]).convert('RGB')).astype(float)
N=64; p=16
g=np.zeros((N,N,3))
for j in range(N):
  for i in range(N):
    c=a[j*p+4:j*p+12, i*p+4:i*p+12].reshape(-1,3); g[j,i]=np.median(c,0)
L=g.mean(2)
out=L<70
# fuera: flood desde el borde por celdas que no son contorno
vis=np.zeros((N,N),bool); q=deque([(0,0)])
while q:
  x,y=q.popleft()
  if x<0 or y<0 or x>=N or y>=N or vis[y,x] or out[y,x]: continue
  vis[y,x]=True; q.extend([(x+1,y),(x-1,y),(x,y+1),(x,y-1)])
alpha=(~vis).astype('uint8')*255
img=np.dstack([g.clip(0,255).astype('uint8'),alpha])
ys,xs=np.nonzero(alpha); img=img[ys.min():ys.max()+1, xs.min():xs.max()+1]
Image.fromarray(img,'RGBA').save(sys.argv[2]); print(img.shape)
