"""Draws test pages with the same labels and arrangement as the device printouts. Invented values, no patient."""
import json, random, sys, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter
F='/usr/share/fonts/truetype/'
import glob
reg=[f for f in glob.glob(F+'**/LiberationSans-Regular.ttf',recursive=True)+glob.glob(F+'**/DejaVuSans.ttf',recursive=True)][0]; bold=reg.replace('-Regular','-Bold')
def ft(s,b=False): return ImageFont.truetype(bold if b and os.path.exists(bold) else reg,s)
def blobs(d,r,x,y,w,h):
    c=['#2fb84f','#8fd14f','#ffe04a','#ffa53a','#35b7d6']
    for i in range(5): d.ellipse([x+i*w*.09,y+i*h*.09,x+w-i*w*.09,y+h-i*h*.09],fill=c[(i+r.randint(0,4))%5])
    for i in range(18): d.text((x+r.random()*w*.85+6,y+r.random()*h*.85+6),f'{r.uniform(40,46):.1f}',fill='black',font=ft(17))
def penta(seed,eye):
    r=random.Random(seed); im=Image.new('RGB',(2200,1500),'white'); d=ImageDraw.Draw(im); v={}
    d.rectangle([0,0,2200,60],fill='#d8dce4'); d.text((20,14),'OCULUS - PENTACAM',font=ft(28,1),fill='black'); d.text((820,14),'4 Maps Refractive',font=ft(28,1),fill='black')
    x=20; k1=round(r.uniform(41,45),1); k2=round(k1+r.uniform(.3,2.5),1); rf,rs=round(337.5/k1,2),round(337.5/k2,2); b1=-round(r.uniform(5.7,6.1),1); b2=round(b1-.3,1)
    q=round(r.uniform(-.5,-.05),2); a1=round(r.uniform(1,179),1); ast=round(k2-k1,1); rmin=round(337.5/(k2+.6),2)
    def line(y,parts,bg=None):
        for px,t,c in parts: d.text((x+px,y),t,font=ft(23),fill=c)
    y=80
    d.text((x,y),f'Exam Date: 2{r.randint(1,8)}/11/2026',font=ft(23),fill='black'); d.text((x+300,y),f'Eye: {"Right" if eye=="OD" else "Left"}',font=ft(23),fill='black'); y+=50
    for name,(R1,K1),(R2,K2),A,Q,rm in (('Cornea Front',(rf,k1),(rs,k2),ast,q,rmin),('Cornea Back',(round(-40/b1,2),b1),(round(-40/b2,2),b2),.3,-.31,6.12)):
        d.rectangle([x,y,x+500,y+34],fill='#e8ecf4'); d.text((x+160,y+3),name,font=ft(24,1),fill='black'); y+=44
        line(y,[(0,'Rf:','black'),(60,f'{R1:.2f} mm','black'),(250,'K1:','black'),(320,f'{K1:.1f} D','black')]); y+=36
        line(y,[(0,'Rs:','black'),(60,f'{R2:.2f} mm','black'),(250,'K2:','#b00'),(320,f'{K2:.1f} D','#b00')]); y+=36
        line(y,[(0,'Rm:','black'),(60,f'{(R1+R2)/2:.2f} mm','black'),(250,'Km:','black'),(320,f'{(K1+K2)/2+1e-6:.1f} D','black')]); y+=36
        line(y,[(0,'QS: OK','black'),(130,f'Axis: (flat)','black'),(270,f'{a1:.1f}°','black'),(360,f'Astig: {A:.1f} D','black')]); y+=36
        line(y,[(0,'Q-val: (8mm)','black'),(160,f'{Q:.2f}','black'),(250,'Rper: 7.88 mm','black')]); y+=34; line(y,[(250,f'Rmin: {rm:.2f} mm','black')]); y+=46
    v.update(K1=k1,K2=k2,Km=float(f'{(k1+k2)/2+1e-6:.1f}'),Rf=rf,Rs=rs,K1b=b1,K2b=b2,Rfb=round(-40/b1,2),Rsb=round(-40/b2,2),ax1=a1,astig=ast,Q=q,Rmin=rmin)
    th=r.randint(470,560); s=-1 if eye=='OD' else 1; tx,ty=s*round(r.uniform(.3,1),2),-round(r.uniform(.1,.9),2); km=round(k2+r.uniform(.2,1.5),1)
    d.text((x+250,y),'Pachy:',font=ft(21),fill='black'); d.text((x+350,y),'x[mm]  y[mm]',font=ft(21),fill='black'); y+=32
    for lab,sym,val,X,Y in (('Pupil Center:','+',f'{th+12} µm',.11,.06),('Pachy Vertex N.:','',f'{th+10} µm',0,0),('Thinnest Locat.:','○',f'{th} µm',tx,ty),('K Max. (Front):','',f'{km:.1f} D',-.4,-1.2)):
        line(y,[(0,lab,'black'),(190,sym,'black'),(235,val,'black'),(345,f'{X:+.2f}','black'),(430,f'{Y:+.2f}','black')]); y+=36
    v.update(pupil=th+12,apex=th+10,thin=th,thin_x=tx,thin_y=ty,Kmax=km)
    acd,ang=round(r.uniform(2.6,3.6),2),round(r.uniform(28,45),1); y+=16
    line(y,[(0,'Cornea Volume: 60.2 mm³','black'),(290,'HWTW: 11.9 mm','black')]); y+=36; line(y,[(0,'Chamber Volume: 178 mm³','black'),(290,f'Angle: {ang:.1f}°','black')]); y+=36
    line(y,[(0,f'A.C. Depth (Int.): {acd:.2f} mm','black'),(290,'Pupil Dia: 3.12 mm','black')]); v.update(ACD=acd,angle=ang)
    for i,(a,b) in enumerate(((560,90),(1390,90),(560,800),(1390,800))): blobs(d,r,a+60,b+40,660,600); d.text((a+40,b),['Axial / Sagittal Curvature (Front)','Elevation (Front)','Corneal Thickness','Elevation (Back)'][i],font=ft(23,1),fill='black'); d.text((a+20,b+40),eye,font=ft(30,1),fill='black')
    return im,v,'Pentacam'
def bad(seed,eye):
    r=random.Random(seed); im=Image.new('RGB',(2200,1500),'white'); d=ImageDraw.Draw(im); v={}
    d.rectangle([0,0,2200,60],fill='#d8dce4'); d.text((20,14),'OCULUS - PENTACAM  Belin/Ambrósio Enhanced Ectasia',font=ft(28,1),fill='black'); d.text((20,80),'Exam Date: 25/11/2026',font=ft(23),fill='black'); d.text((330,80),f'Eye: {"Right" if eye=="OD" else "Left"}',font=ft(23),fill='black')
    for i in range(4): blobs(d,r,40+i%2*620,160+i//2*560,540,500)
    x=1360; y=140; p=[round(r.uniform(.5,.8),2)]; p+=[round(p[0]+r.uniform(.1,.4),2)]; p+=[round(p[1]+r.uniform(.1,.5),2)]; th=r.randint(470,560); art=round(th/p[2]); fe,be=r.randint(-2,7),r.randint(2,18)
    k1=round(r.uniform(41,45),1); d.text((x,y),f'K1: {k1:.1f} D',font=ft(25),fill='black'); d.text((x+280,y),f'K2: {k1+.8:.1f} D',font=ft(25),fill='black'); y+=44; d.text((x,y),f'KMax: {k1+1.6:.1f} D',font=ft(25),fill='black'); d.text((x+280,y),f'Thinnest: {th} µm',font=ft(25),fill='black'); y+=44
    d.text((x,y),f'F.Ele.Th: {fe} µm',font=ft(25),fill='black'); d.rectangle([x+275,y-3,x+500,y+33],fill='#ffe04a'); d.text((x+280,y),f'B.Ele.Th: {be} µm',font=ft(25),fill='black'); y+=70
    d.text((x,y),'Progression Index',font=ft(25,1),fill='black'); y+=42
    for i,(n,q) in enumerate((('Min',p[0]),('Max',p[2]),('Avg',p[1]))): d.text((x+i*200,y),f'{n}: {q:.2f}',font=ft(25),fill='black')
    y+=42; d.text((x,y),f'ARTmax: {art}',font=ft(25),fill='black'); v.update(K1=k1,K2=round(k1+.8,1),Kmax=round(k1+1.6,1),thin=th,front_elev_thin=fe,back_elev_thin=be,PPImin=p[0],PPIavg=p[1],PPImax=p[2],ARTmax=art)
    y=1330
    for i,n in enumerate(('Df','Db','Dp','Dt','Da','D')):
        q=round(r.uniform(-.9,4.5),2); X=130+i*330; d.rectangle([X-8,y-8,X+200,y+44],fill='white' if q<1.6 else '#ffe04a' if q<2.6 else '#d92d20',outline='black'); d.text((X,y),f'{n}: {q:.2f}',font=ft(31,1),fill='white' if q>=2.6 else 'black'); v['BAD_D' if n=='D' else n]=q
    d.text((650,150),eye,font=ft(30,1),fill='black'); return im,v,'Pentacam'
def sirius(seed,eye):
    r=random.Random(seed); im=Image.new('RGB',(2200,1500),'#fbfbfb'); d=ImageDraw.Draw(im); v={}
    d.text((20,14),'CSO  Sirius  Phoenix',font=ft(30,1),fill='#123'); d.text((900,14),eye,font=ft(34,1),fill='black'); d.text((1500,14),'25/11/2026',font=ft(24),fill='black')
    for i in range(4): blobs(d,r,40+i%2*380,100+i//2*420,340,380)
    def tri(x,y,c): d.polygon([(x,y+24),(x+13,y),(x+26,y+24)],fill=c,outline='black')
    x=850; y=110; d.text((x,y),'Keratoconus screening',font=ft(25,1),fill='#046'); y+=46
    sif,sib,kvf,kvb,bf,bb=round(r.uniform(-.8,3),2),round(r.uniform(-.2,.8),2),r.randint(3,20),r.randint(8,45),round(r.uniform(.1,2),2),round(r.uniform(.05,1.2),2)
    for n,t in (('SIf',f'{sif:.2f} D'),('KVf',f'{kvf} µm'),('BCVf',f'{bf:.2f} D @ 268°'),('SIb',f'{sib:.2f} D'),('KVb',f'{kvb} µm'),('BCVb',f'{bb:.2f} D @ 251°'),('Thk',f'{r.randint(480,540)} µm')):
        d.text((x+34,y),n,font=ft(24),fill='black'); d.text((x+130,y),t,font=ft(24),fill='black'); n in('SIf','SIb','BCVf','BCVb') and tri(x,y,'#ffe04a'); y+=40
    cl=r.choice(['Normal','Suspect keratoconus','Keratoconus compatible']); d.text((x+34,y),'Class',font=ft(24),fill='black'); d.text((x+130,y),cl,font=ft(24),fill='black'); v.update(SIf=sif,SIb=sib,KVf=kvf,KVb=kvb,BCVf=bf,BCVb=bb,Class=cl)
    x=1320; y=110; k1=round(r.uniform(41,45),2); k2=round(k1+r.uniform(.3,2.5),2); a=r.randint(1,89); d.text((x,y),'Sim-k',font=ft(25,1),fill='#046'); y+=44
    for n,t,c in (('K1',f'{k1:.2f} D @ {a}°','#024'),('K2',f'{k2:.2f} D @ {a+90}°','#c00'),('Avg',f'{(k1+k2)/2+1e-7:.2f} D','black'),('Cyl',f'{k1-k2:.2f} D Ax {a}°','black')): d.text((x+10,y),n,font=ft(24),fill=c); d.text((x+90,y),t,font=ft(24),fill=c); y+=38
    v.update(K1=k1,K2=k2,Km=float(f'{(k1+k2)/2+1e-7:.2f}'),astig=round(k1-k2,2),ax1=a,ax2=a+90); y+=20
    d.text((x,y),'Anterior  Ø = 3 mm',font=ft(25,1),fill='#046'); y+=44
    for n in ('K1','K2','Avg'): d.text((x+10,y),n,font=ft(24),fill='black'); d.text((x+90,y),f'{r.uniform(41,46):.2f} D @ 33°',font=ft(24),fill='black'); y+=38
    x=1800; y=110; th=r.randint(470,560); cur=round(r.uniform(43,50),2); ad=round(r.uniform(2.6,3.4),2); ang=r.randint(28,48)
    for head,ls in (('Thinnest location',[f'Thk = {th} µm','x = -0.52 mm','y = -0.61 mm']),('Apex',[f'Curv = {cur:.2f} D','x = 0.31 mm']),('Anterior chamber',[f'CCT + AD = 0.53 + {ad:.2f} mm',f'Volume = 142 mm³',f'Iridocorneal angle = {ang}°'])):
        d.text((x,y),head,font=ft(25,1),fill='#046'); y+=42
        for l in ls: d.text((x+10,y),l,font=ft(23),fill='black'); y+=36
        y+=16
    v.update(thin=th,apex_curv=cur,ACD=ad,angle=ang); return im,v,'Sirius'
def photo(im,seed):
    import cv2,numpy as np
    r=random.Random(seed); a=np.array(im)[:,:,::-1]; h,w=a.shape[:2]; j=lambda m:r.uniform(-m,m)
    P=np.float32([[0,0],[w,0],[w,h],[0,h]]); Q=np.float32([[60+j(25),60+j(25)],[w-60+j(25),60+j(25)],[w-60+j(25),h-60+j(25)],[60+j(25),h-60+j(25)]]); a=cv2.warpPerspective(a,cv2.getPerspectiveTransform(P,Q),(w,h),borderValue=(120,130,140))
    a=cv2.GaussianBlur(a,(0,0),.9); sh=np.linspace(.78,1.02,w)[None,:,None]; a=np.clip(a*sh+np.random.default_rng(seed).normal(0,5,a.shape),0,255).astype('uint8'); return Image.fromarray(a[:,:,::-1])
if __name__=='__main__':
    out=sys.argv[1]; n=int(sys.argv[2]); os.makedirs(out,exist_ok=True); T={}
    for i in range(n):
        for nm,f in (('maps',penta),('bad',bad),('sirius',sirius)):
            eye='OD' if i%2 else 'OS'; im,v,dev=f(100+i,eye)
            for kind in ('scan','photo'):
                name=f'{nm}{i}{kind}.jpg'; (photo(im,i) if kind=='photo' else im).save(f'{out}/{name}',quality=88); T[name]=dict(device=dev,eye=eye,values=v)
    json.dump(T,open(f'{out}/truth.json','w'),indent=0,ensure_ascii=False)
