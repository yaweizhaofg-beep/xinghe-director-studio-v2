"""Declarative modelling operators. All coordinates are metres in Blender space."""
from math import cos, sin, pi, radians, sqrt, hypot, isfinite
from random import Random

# Each component is a separate, editable mesh. These limits apply before building.
def check_ops(plan):
    ops=plan.get('ops', [])
    if not isinstance(ops,list) or len(ops)>64:
        raise ValueError('最多 64 组参数操作')
    def num(x,lo=-200,hi=200):
        return type(x) in (float,int) and lo<=x<=hi and isfinite(x)
    def vec(v,n):
        return isinstance(v,list) and len(v)==n and all(num(x) for x in v)
    def points(v,n,low):
        return isinstance(v,list) and low<=len(v)<=48 and all(vec(p,n) for p in v)
    if not num(plan.get('floorZ',0),-100,100):
        raise ValueError('地面标高无效')
    cost=0
    for o in ops:
        if not isinstance(o,dict) or not isinstance(o.get('name'),str) or not 1<=len(o['name'])<=64:
            raise ValueError('请为参数操作命名')
        k=o.get('op')
        ok=vec(o.get('at',[0,0,0]),3) and num(o.get('yaw',0),-3600,3600)
        if k in ('sweep','array'):
            ok=ok and points(o.get('path'),3,2) and type(o.get('smooth',False)) is bool
            if k=='sweep':
                ok=ok and (points(o['profile'],2,3) if 'profile' in o else num(o.get('radius'),.002,20))
            else:
                ok=ok and type(o.get('count')) is int and 2<=o['count']<=80 and o.get('shape') in ('box','column','cylinder','sphere','cone','lamp','chair','tree','frame','table','house','pavilion')
                if o.get('shape') in ('house','pavilion'):ok=ok and o['count']<=12
        elif k=='extrude':
            ok=ok and points(o.get('profile'),2,3) and vec(o.get('vector'),3) and abs(o['vector'][2])>.0001
        elif k=='lathe':
            ok=ok and points(o.get('profile'),2,2) and all(p[0]>0 for p in o['profile'])
        elif k=='loft':
            rings=o.get('sections')
            ok=ok and isinstance(rings,list) and 2<=len(rings)<=32 and all(points(r,3,3) and len(r)==len(rings[0]) for r in rings)
        elif k=='bridge':
            ok=ok and num(o.get('length'),6,120) and num(o.get('span'),3,o['length']*.9) and num(o.get('width'),1.5,20) and num(o.get('rise'),1.6,16)
            ok=ok and o.get('arches',1) in (1,3) and type(o.get('arches',1)) is int
            if ok and o.get('arches')==3:
                ok=o['length']>=18 and .25*o['length']<=o['span']<=.36*o['length']
        elif k not in ('pavilion','house','willow','boat','pagoda'):
            ok=False
        if k in ('array','pavilion','house','willow','boat','pagoda'):
            ok=ok and vec(o.get('size'),3) and min(o['size'])>=.02
        if not ok:
            raise ValueError('无效参数：'+o['name'])
        if k=='array' and o['shape'] in ('house','pavilion'):
            cost+=max(0,o['count']-5)
        cost+=5 if k in ('bridge','willow','array','pagoda') else 2 if k=='sweep' else 1
    if cost>140:
        raise ValueError('场景过于复杂，请减少阵列或曲线')
    return ops


def sub(a,b):return tuple(i-j for i,j in zip(a,b))
def add(a,b):return tuple(i+j for i,j in zip(a,b))
def mul(a,f):return tuple(i*f for i in a)
def unit(a):
    n=hypot(*a)
    if n<1e-8:raise ValueError('请检查重合路径点')
    return mul(a,1/n)
def cross(a,b):
    x,y,z=a;u,v,w=b
    return (y*w-z*v,z*u-x*w,x*v-y*u)


def path_points(pts,smooth):
    if not smooth or len(pts)<3:return pts
    result=[]
    for i in range(len(pts)-1):
        a,b,c,d=pts[max(0,i-1)],pts[i],pts[i+1],pts[min(i+2,len(pts)-1)]
        for j in range(6):
            t=j/6
            result.append(tuple(.5*(2*y+(z-x)*t+(2*x-5*y+4*z-w)*t*t+(3*y-x-3*z+w)*t**3) for x,y,z,w in zip(a,b,c,d)))
    return result+[pts[-1]]


def samples(p,n):
    lengths=[hypot(*sub(b,a)) for a,b in zip(p,p[1:])]
    if min(lengths)<1e-8:raise ValueError('路径点不能重叠')
    j=0
    for i in range(n):
        t=sum(lengths)*i/(n-1)
        while j<len(lengths)-1 and t>sum(lengths[:j+1]):j+=1
        yield add(p[j],mul(sub(p[j+1],p[j]),(t-sum(lengths[:j]))/lengths[j]))


class Mesh:
    def __init__(self):
        self.v=[];self.f=[]

    def append(self,geo,at):
        v,f=geo;b=len(self.v)
        self.v.extend(add(at,t) for t in v)
        self.f.extend(tuple(i+b for i in face) for face in f)

    def loft(self,rings,caps=True,closed=True):
        b=len(self.v);n=len(rings[0])
        for ring in rings:self.v.extend(ring)
        if caps:self.f.append(tuple(range(b+n-1,b-1,-1)))
        for _ in rings[1:]:
            for i in range(n if closed else n-1):
                a=b+i;c=b+(i+1)%n
                self.f.append((a,c,c+n,a+n))
            b+=n
        if caps:self.f.append(tuple(range(b,b+n)))

    def box(self,x,y,z,w,d,h):
        self.loft([[(x+i*w/2,y+j*d/2,t) for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))] for t in (z,z+h)])

    def lathe(self,x,y,z,profile,n=16):
        self.loft([[(x+r*cos(2*pi*i/n),y+r*sin(2*pi*i/n),z+t) for i in range(n)] for r,t in profile])

    def sweep(self,p,r=.05,profile=None,n=8):
        section=profile or [(r*cos(2*pi*i/n),r*sin(2*pi*i/n)) for i in range(n)]
        rings=[];u=None
        for i,a in enumerate(p):
            tangent=unit(sub(p[min(i+1,len(p)-1)],p[max(i-1,0)]))
            if u is None or hypot(*cross(tangent,u))<.0001:
                u=cross((0,0,1) if abs(tangent[2])<.98 else (0,1,0),tangent)
            v=unit(cross(tangent,u));u=unit(cross(v,tangent))
            rings.append([add(a,add(mul(u,x),mul(v,y))) for x,y in section])
        self.loft(rings)

    def beam(self,p,w,h):
        self.sweep(p,profile=[(-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2)])

    def side(self,outline,y,d):
        self.loft([[(x,t,z) for x,z in outline] for t in (y+d/2,y-d/2)])


def make(o,geometry):
    m=Mesh();k=o['op']
    if k=='sweep':
        m.sweep(path_points(o['path'],o.get('smooth')),o.get('radius'),o.get('profile'),12)
    elif k=='array':
        if o['shape'] in ('house','pavilion'):
            geo=make({'op':o['shape'],'size':o['size']},geometry)
        else:
            geo=geometry(o['shape'],*o['size'])
        for point in samples(path_points(o['path'],o.get('smooth')),o['count']):m.append(geo,point)
    elif k=='extrude':
        ring=[(x,y,0) for x,y in o['profile']]
        m.loft([ring,[add(p,o['vector']) for p in ring]])
    elif k=='loft':m.loft(o['sections'])
    elif k=='lathe':m.lathe(0,0,0,o['profile'],32)
    elif k=='bridge':bridge(m,o['length'],o['width'],o['rise'],o['span'],o.get('arches',1))
    else:
        {'pavilion':pavilion,'house':house,'willow':willow,'boat':boat,'pagoda':pagoda}[k](m,*o['size'])
    return m.v,m.f

def bridge(m,length,width,rise,span,arches=1):
    # Local origin is the centre of the flat acting area. Water is at -rise.
    a=length/2;b=width/2;r=span/2;flat=length/9 if arches==3 else min(.19*span,.105*length)
    drop=.76*rise;spring=-rise-.12;vault=.81*rise;ring=min(.45,.09*rise,r*.19,(a-r)*.9)
    def deck(x):return -drop*(max(0,(abs(x)-flat)/(a-flat))**1.48)
    def arch(center,radius,height):
        def curve(t,offset):
            return (center+(radius+offset)*sin(t),spring+(height+offset)*cos(t))
        # The soffit remains open through the full width of the deck.
        n=45
        for i in range(n):
            lo=pi*(i/n-.5);hi=pi*((i+1)/n-.5)
            p,q=curve(lo,0),curve(hi,0)
            u,v=curve(lo,ring),curve(hi,ring)
            m.side([p,q,v,u],0,width+.12)
            for sign in (-1,1):
                lip=ring*(1.18 if i==n//2 else 1)
                m.side([curve(lo+.001,0),curve(hi-.001,0),curve(hi-.001,lip),curve(lo+.001,lip)],sign*(b+.08),.12)
            m.side([u,v,(v[0],deck(v[0])-.072),(u[0],deck(u[0])-.072)],0,width)
    arch(0,r,vault)
    side_center=a*11/18
    if arches==3:
        for sign in (-1,1):
            arch(sign*side_center,r/2,.47*rise)
    for sign in (-1,1):
        x0=min(a,r+ring)
        spans=[(x0,a)] if arches==1 else [(x0,side_center-r/2-ring),(side_center+r/2+ring,a)]
        for left,right in spans:
            m.side([(sign*left,spring),(sign*right,spring)]+[(sign*x,deck(x)-.072) for x in (right-(right-left)*j/16 for j in range(17))],0,width)
        # Staggered relief courses on the spandrels, cut back at the arch.
        for j in range(round(rise/.31)):
            z=spring+.3*j
            low=(r+ring)*sqrt(max(0,1-((z-spring)/(vault+ring))**2))
            x=low+.028
            while x<a-.06:
                right=min(a,x+(.52 if j%2 else .85) if x==low+.028 else x+.85)
                for face in (-1,1):
                    side_cut=(r/2+ring)*sqrt(max(0,1-((z-spring)/(.47*rise+ring))**2))
                    if arches==3 and side_cut and x<side_center+side_cut and right>side_center-side_cut:continue
                    if z+.3<deck(right)-.1:
                        m.box(sign*(x+right)/2,face*(b+.007),z,right-x-.014,.034,.285)
                x=right
    steps=max(8,round(drop/.145))
    # Uniform risers on each approach, with the top tread meeting the landing.
    landing=max(5,round(flat*2/.6)|1)
    def paving(x0,x1,z):
        for i in range(5):
            m.box((x0+x1)/2,-b+(i+.5)*width/5,z-.24,abs(x1-x0)-.007,width/5-.007,.24)
    m.box(0,0,-.13,2*flat,width-.02,.122)
    for i in range(landing):
        paving(-flat+2*flat*i/landing,-flat+2*flat*(i+1)/landing,0)
    for s in [-1,1]:
        for i in range(steps):
            x=flat+(a-flat)*i/steps;end=flat+(a-flat)*(i+1)/steps
            paving(s*x,s*end,deck(x))
        for face in [-1,1]:
            m.box(s*(a-.4),face*(b-.18),-rise,.92,.74,rise-drop+.32)
    for face in [-1,1]:
        y=face*(b-.14)
        xs=[a*i/10 for i in range(-10,11)]
        for j,x in enumerate(xs):
            z=deck(x);m.box(x,y,z-.14,.32,.32,1.25)
            m.box(x,y,z+1.065,.39,.39,.09)
            m.lathe(x,y,z+1.15,[(.148,0),(.105,.07),(.158,.16),(.12,.22),(.045,.275),(.008,.31)],12)
            for petal in range(7):
                t=petal*2*pi/7
                m.lathe(x+.104*cos(t),y+.104*sin(t),z+1.2,[(.026,0),(.059,.07),(.006,.17)],5)
            if not j:continue
            left=xs[j-1]
            points=[left+(x-left)*i/6 for i in range(7)]
            for high,w,h in [(-.035,.37,.24),(.29,.17,.13),(.91,.215,.15),(.994,.17,.036)]:
                m.beam([(u,y,deck(u)+high) for u in points],w,h)
            for u in points[1:-1:2]:
                m.lathe(u,y,deck(u)+.33,[(.085,0),(.085,.07),(.053,.13),(.074,.25),(.045,.42),(.084,.47),(.084,.53)],8)


def roof(m,w,d,z,h):
    # Curved hip roof. Sweep the eave and ridge on a common height field.
    def point(u,v,s):
        flare=(abs(u)**4)*v**2
        return (w*.5*u*(.55+.45*v),s*d*.5*v,z+h*((1-v)**1.65+.34*flare))
    for s in (-1,1):
        rows=[[point(u/12,j/8,s) for u in range(-12,13)] for j in range(9)]
        m.loft([row+[add(p,(0,0,-.095)) for p in reversed(row)] for row in rows])
        m.beam(rows[-1],.12,.16)
        for i in range(25):
            m.sweep([row[i] for row in rows],.07 if i in (0,24) else .033,n=6)
        for end in (-1,1):
            m.beam([point(end,j/8,s) for j in range(9)]+[(end*w*.53,s*d*.54,z+.53*h)],.115,.13)
    m.beam([(i*w*.031,0,z+h*(1+.15*(i/10)**8)) for i in range(-10,11)],.2,.22)


def pavilion(m,w,d,h):
    m.box(0,0,0,w*.8,d*.8,.25)
    for x in (-w*.31,w*.31):
        for y in (-d*.31,d*.31):
            m.lathe(x,y,.25,[(.24,0),(.24,.14),(.14,.25),(.14,.65*h-.27),(.245,.65*h-.22),(.245,.65*h)],12)
            for j in range(3):
                m.box(x,y,h*.58+j*.12,.38+j*.24,.38+j*.24,.12)
        m.box(x,0,.62*h,.2,d*.78,.26)
        m.box(0,x/w*d,.62*h,w*.78,.2,.26)
    roof(m,w,d,.66*h,.26*h)
    m.lathe(0,0,.92*h,[(.22,0),(.12,.055*h),(.01,.1*h)])


def house(m,w,d,h):
    levels=2 if h>=5.8 else 1
    storey=h*.76/levels
    m.box(0,0,0,w*.84,d*.78,h*.755)
    for j in range(levels):
        z=j*storey
        for s in (-1,1):
            y=s*d*.395
            m.box(0,y,z+.15,w*.88,.24,.28)
            m.box(0,y,z+storey-.27,w*.91,.25,.22)
            for i in range(5):
                m.box((i-2)*w*.202,y,z,.15,.23,storey)
            for i in [-1,0,1]:
                x=i*w*.22
                m.box(x,y,z+.71,w*.192,.26,.12)
                for k in range(-3,4):
                    m.box(x+k*w*.028,y+s*.105,z+.76,.042,.055,storey*.48)
                for k in range(3):
                    m.box(x,y+s*.12,z+.76+k*storey*.24,w*.18,.055,.049)
            if j:
                m.box(0,y,z-.08,w*.91,d*.28,.16)
                m.box(0,s*d*.518,z+.82,w*.89,.13,.13)
                for k in range(-9,10):m.box(k*w*.048,s*d*.518,z,.062,.065,.84)
        if j:roof(m,w*1.04,d*1.14,z+.11,.53)
    roof(m,w,d,h*.77,h*.23)


def pagoda(m,w,d,h):
    for i in range(5):
        f=1-i*.12;z=i*h*.18
        m.box(0,0,z,w*f*.61,d*f*.61,h*.135)
        for s in [-1,1]:
            for k in range(-2,3):m.box(k*w*f*.14,s*d*f*.314,z,.12,.13,h*.13)
        roof(m,w*f,d*f,z+.127*h,.061*h)
    m.lathe(0,0,.9*h,[(.28,0),(.11,.1*h),(.01,.135*h)])


def boat(m,w,d,h):
    # Long axis X. Tapered hull and raised, ribbed awning.
    sections=[]
    for i in range(-8,9):
        t=i/8;b=d*(.49-.445*t**4);z=h*.22*t**4
        sections.append([(w*t/2,b*f,z+u*h) for f,u in ((-.66,0),(.66,0),(1,.28),(-1,.28))])
    m.loft(sections)
    for side in (2,3):m.sweep([s[side] for s in sections],.045)
    def rib(x):return [(w*x,d*.415*cos(j*pi/14),h*(.28+.71*sin(j*pi/14))) for j in range(15)]
    m.loft([rib(-.24),rib(.21)],False,False)
    for j in range(7):m.sweep(rib(-.24+.075*j),.034,n=6)
    m.sweep([(-.44*w,0,.43*h),(-.65*w,.5*d,.03*h)],.043)


def willow(m,w,d,h):
    rng=Random(42)
    m.sweep([(0,0,0),(.18,0,h*.28),(-.13,.02,h*.5),(0,0,h*.76)],.17)
    for i in range(15):
        t=2*pi*i/15;c,s=cos(t),sin(t)
        z=h*rng.uniform(.64,.94)
        path=path_points([(0,0,.42*h),(.16*w*c,.16*d*s,z),(.39*w*c,.39*d*s,z+.035*h),(.47*w*c,.47*d*s,z-.085*h)],True)
        m.sweep(path,.072,n=6)
        for j in range(6):
            x,y,q=path[7+j*2];fall=rng.uniform(.24,.57)*h
            strand=[(x+c*.24*u+.06*sin(u*6+t),y+s*.2*u,q-u*fall) for u in (0,.2,.5,.8,1)]
            m.sweep(strand,.017,n=4)
            for k in range(4):
                u=(k+.5)/5
                pos=(x+c*.24*u+.06*sin(u*6+t),y+s*.2*u,q-u*fall)
                m.sweep([pos,add(pos,((.085 if k%2 else -.085),.032,-.18))],.034,n=3)
