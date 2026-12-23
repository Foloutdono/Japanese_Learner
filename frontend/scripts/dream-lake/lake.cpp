// 夢の湖 — Dream lake's scene (plan 358): the lake under Fuji that Today's
// prints and the ambiance are about, ray-traced once the way a console's
// menu was pre-rendered. A viaduct with the train standing on it, the
// line's poles, the station's sign (つじ), a tiled platform at the foot;
// the clouds a grid of puffs marched into a panorama; by night the disc's
// light and the stars, by day the same place at noon. build.mjs calls it:
//
//   lake OUT W H SAMPLES DAY f horizon moonX moonY [key=value ...]
//
// f, horizon and the disc's place are fractions of the frame; the keys
// move a thing (signX, poleX, fujiX, trainX ...). It writes linear
// floats, which art.py finishes.
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <vector>
#include <algorithm>
#include <string>
using namespace std;
struct V{float x,y,z;V(float a=0){x=y=z=a;}V(float a,float b,float c):x(a),y(b),z(c){}};
inline V operator+(V a,V b){return V(a.x+b.x,a.y+b.y,a.z+b.z);}inline V operator-(V a,V b){return V(a.x-b.x,a.y-b.y,a.z-b.z);}
inline V operator*(V a,V b){return V(a.x*b.x,a.y*b.y,a.z*b.z);}inline V operator*(V a,float s){return V(a.x*s,a.y*s,a.z*s);}
inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}inline V norm(V a){return a*(1/sqrtf(dot(a,a)));}
inline float cl(float x,float a=0,float b=1){return x<a?a:x>b?b:x;}inline float ss(float a,float b,float x){float t=cl((x-a)/(b-a));return t*t*(3-2*t);}
inline float mixf(float a,float b,float t){return a+(b-a)*t;}inline V mix(V a,V b,float t){return a*(1-t)+b*t;}
inline float fr(float x){return x-floorf(x);}
inline unsigned hu(unsigned x){x^=x>>16;x*=0x7feb352d;x^=x>>15;x*=0x846ca68b;x^=x>>16;return x;}
inline float h3(int x,int y,int z){return (hu(x*73856093u^hu(y*19349663u^hu(z*83492791u)))&0xffffff)/16777215.f;}
float vn(V p){float fx=floorf(p.x),fy=floorf(p.y),fz=floorf(p.z);int x=fx,y=fy,z=fz;float u=p.x-fx,v=p.y-fy,w=p.z-fz;u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w);
 auto L=mixf;return L(L(L(h3(x,y,z),h3(x+1,y,z),u),L(h3(x,y+1,z),h3(x+1,y+1,z),u),v),L(L(h3(x,y,z+1),h3(x+1,y,z+1),u),L(h3(x,y+1,z+1),h3(x+1,y+1,z+1),u),v),w);}
float fbm(V p,int o){float a=.5,s=0,n=0;for(int i=0;i<o;i++){s+=a*vn(p);n+=a;p=p*2.03f+V(17.1,3.7,9.2);a*=.5;}return s/n;}
V hex(int c){auto f=[](int v){float x=v/255.f;return x<=.04045f?x/12.92f:powf((x+.055f)/1.055f,2.4f);};return V(f(c>>16&255),f(c>>8&255),f(c&255));}
bool day=false;float mAz=0,mEl=.58;V moonD;
// ---- clouds: a grid of puffs, marched once into a panorama
const int GX=300,GY=110,GZ=60;const float X0=-260,X1=260,Y0=-6,Y1=175,Z0=150,Z1=290;vector<float> G;
struct Puff{V c;float r;float b;};
float rnd(unsigned&s){s=hu(s+0x9e3779b9);return (s&0xffffff)/16777216.f;}
void buildClouds(int seed,bool wide){G.assign(GX*GY*GZ,-1);vector<Puff> P;unsigned s=seed;
 struct Bank{float x,z,w,h,base;int n;};
 vector<Bank> B={{-92,215,58,88,-2,44},{-40,235,50,34,-2,26},{98,225,56,66,-2,36},{34,250,60,22,-3,24},{-170,215,60,60,-2,34},{175,220,70,92,-2,44},{-10,262,120,12,-3,30}};
 for(auto&b:B)for(int i=0;i<b.n;i++){float t=powf(rnd(s),1.25f);float half=b.w*(1-.78f*t)*.62f;float x=b.x+(rnd(s)*2-1)*half+sinf(t*5+b.x)*5;float r=mixf(17,8,t)*(.6f+.7f*rnd(s))*(b.h>50?1.12f:.78f);
  P.push_back({V(x,b.base+t*b.h,b.z+(rnd(s)*2-1)*18),r,b.base});}
 #pragma omp parallel for schedule(dynamic)
 for(int k=0;k<GZ;k++)for(int j=0;j<GY;j++)for(int i=0;i<GX;i++){V p(mixf(X0,X1,(i+.5f)/GX),mixf(Y0,Y1,(j+.5f)/GY),mixf(Z0,Z1,(k+.5f)/GZ));float m=-1;for(auto&q:P){V d=p-q.c;float e=1-sqrtf(dot(d,d))/q.r;m=max(m,e);}G[(k*GY+j)*GX+i]=m;}
}
float grid(V p){float x=(p.x-X0)/(X1-X0)*GX-.5f,y=(p.y-Y0)/(Y1-Y0)*GY-.5f,z=(p.z-Z0)/(Z1-Z0)*GZ-.5f;if(x<0||y<0||z<0||x>=GX-1||y>=GY-1||z>=GZ-1)return -1;int i=x,j=y,k=z;float u=x-i,v=y-j,w=z-k;auto g=[&](int a,int b,int c){return G[(c*GY+b)*GX+a];};auto L=mixf;
 return L(L(L(g(i,j,k),g(i+1,j,k),u),L(g(i,j+1,k),g(i+1,j+1,k),u),v),L(L(g(i,j,k+1),g(i+1,j,k+1),u),L(g(i,j+1,k+1),g(i+1,j+1,k+1),u),v),w);}
float dens(V p,int o){float g=grid(p);if(g<-.45f)return 0;float n=fbm(p*.085f,o);n=fabsf(n*2-1);float bil=1-n;float f=fbm(p*.05f+V(5),2);float d=g+ (bil-.62f)*.75f+(f-.5f)*.5f;return cl(d*2.6f);}
const int PW=2600,PH=1200;const float AZ=1.05,EL=.92;vector<float> PA;
void skyBase(V d,V&c){float e=cl(d.y,0,1);
 if(day){c=mix(hex(0xe9fbff),hex(0x9fe0fb),ss(0,.16,e));c=mix(c,hex(0x3fa4ee),ss(.10,.48,e));c=mix(c,hex(0x1463c9),ss(.42,.95,e));}
 else{c=mix(hex(0xffd2b0),hex(0x9fe6dc),ss(.0,.055,e));c=mix(c,hex(0x2f9fc0),ss(.03,.17,e));c=mix(c,hex(0x1552a8),ss(.13,.36,e));c=mix(c,hex(0x0a2478),ss(.28,.50,e));c=mix(c,hex(0x030a30),ss(.42,.72,e));}
}
void buildPano(){PA.assign(PW*PH*4,0);V L=moonD;
 #pragma omp parallel for schedule(dynamic,4)
 for(int j=0;j<PH;j++)for(int i=0;i<PW;i++){float az=mixf(-AZ,AZ,(i+.5f)/PW),el=(j+.5f)/PH*EL;V d(sinf(az)*cosf(el),sinf(el),cosf(az)*cosf(el));
  float t0=Z0/d.z,t1=Z1/d.z;int N=100;float dt=(t1-t0)/N;float T=1;V C(0);float t=t0+dt*h3(i,j,7);
  for(int s=0;s<N&&T>.01f;s++,t+=dt){V p=d*t;if(p.y>Y1)break;float ro=dens(p,5);if(ro<=.001f)continue;
   float sh=0;for(int k=1;k<=5;k++){sh+=dens(p+L*(k*k*1.3f),3)*k*1.1f;}float li=expf(-sh*.34f);float pw=1-expf(-ro*3.2f);
   float up=cl(p.y/95.f);float cosv=dot(d,L);float ph=.55f+1.2f*powf(cl(cosv),7.f);
   V amb,sun,warm;if(day){amb=mix(hex(0x9cc8ee),hex(0xd3ecff),up)*.72f;sun=V(1.0,.985,.95)*1.02f;warm=hex(0xffe6e0)*(.26f*(1-up));}
   else{amb=mix(hex(0x3a86b8),hex(0x2453a6),up)*.62f;sun=hex(0xe8fbff)*1.15f;warm=hex(0xff9f94)*(.72f*expf(-up*3.2f));}
   V c=amb*(.55f+.45f*pw)+sun*(li*ph)+warm;float a=1-expf(-ro*dt*.62f);C=C+c*(a*T);T*=1-a;}
  float*q=&PA[(j*PW+i)*4];q[0]=C.x;q[1]=C.y;q[2]=C.z;q[3]=1-T;}
}
void pano(V d,V&c,float&a){float az=atan2f(d.x,d.z),el=asinf(cl(d.y,-1,1));if(fabsf(az)>=AZ-.01f||el<0||el>=EL-.01f){c=V(0);a=0;return;}float x=(az+AZ)/(2*AZ)*PW-.5f,y=el/EL*PH-.5f;x=cl(x,0,PW-2);y=cl(y,0,PH-2);int i=x,j=y;float u=x-i,v=y-j;auto g=[&](int I,int J,int k){return PA[(J*PW+I)*4+k];};float o[4];for(int k=0;k<4;k++)o[k]=mixf(mixf(g(i,j,k),g(i+1,j,k),u),mixf(g(i,j+1,k),g(i+1,j+1,k),u),v);c=V(o[0],o[1],o[2]);a=o[3];}
float fujiX=.16,fujiH=.262,fujiW=.62;
V sky(V d,bool stars=true){V c;skyBase(d,c);float cm=dot(d,moonD);
 if(!day&&stars&&d.y>.12f){float az=atan2f(d.x,d.z)*150,el=asinf(d.y)*150;int i=floorf(az),j=floorf(el);float r=h3(i,j,3);if(r>.972f){float u=fr(az)-.5f-(h3(i,j,5)-.5f)*.6f,v=fr(el)-.5f-(h3(i,j,6)-.5f)*.6f;float b=expf(-(u*u+v*v)*90)*(.4f+2.6f*h3(i,j,8)*h3(i,j,9));c=c+hex(0xd9f4ff)*b*ss(.12,.4,d.y);}}
 // the disc's own light in the air
 float an=acosf(cl(cm,-1,1));c=c+(day?V(1,.98,.9)*(.55f*expf(-an*5.5f)):hex(0x3f86ff)*(.40f*expf(-an*5.2f)));
 // Fuji, far behind the clouds' feet
 float X=d.x/d.z,Y=d.y/d.z;float dx=fabsf(X-fujiX);float cr=fujiW*.055f;float h=dx<cr?fujiH*(1-.02f*sinf(X*300)):fujiH*(powf(cl(1-(dx-cr)/fujiW),1.75f)*.96f+.04f)*(dx<fujiW+cr);
 h+=(fbm(V(X*60,0,2),4)-.5f)*.006f;if(Y<h&&Y>0){float n=fbm(V(X*34,Y*9,1),5);float ang=(X-fujiX);float g1=vn(V(X*30+3,0,4)),g2=vn(V(X*74,2,1)),g3=vn(V(X*170,7,1));float line=fujiH*(.60f+(g1-.5f)*.34f+(g2-.5f)*.20f+(g3-.5f)*.09f)+(n-.5f)*fujiH*.10f;float sn=ss(line-.006f,line+.006f,Y);float side=ss(.05f,-.06f,ang+(n-.5f)*.10f);
  V rock=day?mix(hex(0x4f86bd),hex(0x7fb4dc),side):mix(hex(0x16407f),hex(0x2a78ad),side);V snow=day?mix(hex(0xb8d8f2),hex(0xffffff),side):mix(hex(0x6fa8d8),hex(0xe9fbff),side);V m=mix(rock,snow,sn);V air=day?hex(0xc9efff):hex(0x8fdcd8);m=mix(m,air,cl(1-Y/(fujiH*.62f))*.80f);c=m;}
 V cc;float a;pano(d,cc,a);
 // clouds stand before Fuji only at its foot
 float over=Y<h?ss(fujiH*.50f,fujiH*.12f,Y):1;c=c*(1-a*over)+cc*over;
 // far shore
 float hs=.012f+.018f*fbm(V(X*7,4,0),4)+.006f*fbm(V(X*70,1,0),3);if(Y<hs&&Y>-.001f){V sh=day?hex(0x5aa6a0):hex(0x1c5f86);c=mix(sh,c,day?.35f:.30f);
  if(!day){float lx=X*230;int li=floorf(lx);if(h3(li,2,2)>.62f){float u=fr(lx)-.5f,v=(Y-.006f-.006f*h3(li,1,4))*230;float b=expf(-(u*u*2+v*v)*16);c=c+(h3(li,3,3)>.75f?hex(0xc8ff5a):hex(0xffd08a))*b*3.f;}}}
 // haze at the waterline
 c=mix(c,day?hex(0xeafcff):hex(0xd8f0de),.42f*expf(-cl(Y,0,1)*46));
 return c;}
// ---- things standing in the lake
int SW=0,SH=0;vector<float> SG;void loadSign(const char*f){FILE*q=fopen(f,"rb");if(!q)return;int wh[2];if(fread(wh,4,2,q)==2){SW=wh[0];SH=wh[1];SG.resize(SW*SH*3);if(fread(SG.data(),4,SG.size(),q)!=SG.size())SW=0;}fclose(q);}
V signT(float u,float v){if(!SW)return V(1);float x=cl(u*SW-.5f,0,SW-1.01f),y=cl(v*SH-.5f,0,SH-1.01f);int i=x,j=y;float a=x-i,b=y-j;float o[3];for(int k=0;k<3;k++){auto g=[&](int I,int J){return SG[(J*SW+I)*3+k];};o[k]=mixf(mixf(g(i,j),g(min(i+1,SW-1),j),a),mixf(g(i,min(j+1,SH-1)),g(min(i+1,SW-1),min(j+1,SH-1)),a),b);}return V(o[0],o[1],o[2]);}
struct Hit{float t=1e9;V n,p;int m=0;float u=0,v=0;};
void box(V o,V d,V a,V b,int m,Hit&H){float t0=1e-3,t1=H.t;int ax=-1;float sg=0;float oo[3]={o.x,o.y,o.z},dd[3]={d.x,d.y,d.z},A[3]={a.x,a.y,a.z},B[3]={b.x,b.y,b.z};for(int k=0;k<3;k++){float iv=1/(fabsf(dd[k])<1e-9f?1e-9f:dd[k]);float n=(A[k]-oo[k])*iv,f=(B[k]-oo[k])*iv;float s=-1;if(n>f){swap(n,f);s=1;}if(n>t0){t0=n;ax=k;sg=s;}t1=min(t1,f);if(t0>t1)return;}if(ax<0)return;H.t=t0;H.p=o+d*t0;H.n=V(ax==0?sg:0,ax==1?sg:0,ax==2?sg:0);H.m=m;H.u=(H.p.x-a.x)/(b.x-a.x);H.v=(H.p.y-a.y)/(b.y-a.y);}
void cyl(V o,V d,float cx,float cz,float r,float y0,float y1,int m,Hit&H){float ox=o.x-cx,oz=o.z-cz;float a=d.x*d.x+d.z*d.z,b=ox*d.x+oz*d.z,c=ox*ox+oz*oz-r*r;float D=b*b-a*c;if(D<0)return;float t=(-b-sqrtf(D))/a;if(t<1e-3||t>H.t)return;float y=o.y+d.y*t;if(y<y0||y>y1)return;H.t=t;H.p=o+d*t;H.n=norm(V(ox+d.x*t,0,oz+d.z*t));H.m=m;}
bool wide=false;float platZ=6.3,platY=.9,trainX=0,railZ=34,signX=3.35,signZ=11.2,poleX=-4.6;
Hit trace(V o,V d){Hit H;
 // viaduct
 float yb=1.55;if(o.y+d.y*((railZ-1.3f-o.z)/d.z)<9||o.y+d.y*((railZ+1.3f-o.z)/d.z)<9){
 box(o,d,V(-140,yb-.42f,railZ-1.35f),V(140,yb,railZ+1.35f),1,H);box(o,d,V(-140,yb,railZ-1.35f),V(140,yb+.34f,railZ-1.25f),1,H);
 {float t=(railZ-1.1f-o.z)/d.z;if(t>0){V p=o+d*t;if(p.y<yb&&p.y>0){float q=fr(p.x/4.2f)-.5f;float rr=.44f;float ay=p.y-(yb-.42f-.44f*4.2f*.62f);float ex=q/rr;float top=(yb-.40f)-(1-sqrtf(cl(1-ex*ex)))*1.0f;if((fabsf(q)>rr||p.y>top)&&t<H.t){H.t=t;H.p=p;H.n=V(0,0,-1);H.m=1;}(void)ay;}}}
 for(int k=0;k<4;k++){float x=trainX+(k-1.5f)*9.15f;box(o,d,V(x-4.45f,yb+.28f,railZ-1.05f),V(x+4.45f,yb+2.72f,railZ+1.05f),2,H);box(o,d,V(x-4.0f,yb+.02f,railZ-.8f),V(x+4.0f,yb+.3f,railZ+.8f),3,H);}}
 // poles
 for(int k=0;k<14;k++){float z=11+k*13.f;float x=poleX-.012f*z;cyl(o,d,x,z,.095f,-1,9.2f,3,H);box(o,d,V(x-1.05f,8.35f,z-.05f),V(x+1.05f,8.50f,z+.05f),3,H);box(o,d,V(x-.75f,7.55f,z-.05f),V(x+.75f,7.68f,z+.05f),3,H);if(k%3==1){box(o,d,V(x-.12f,6.4f,z-.55f),V(x+.12f,6.55f,z),3,H);}}
 // the station's sign
 box(o,d,V(signX-1.55f,1.72f,signZ-.09f),V(signX+1.55f,3.12f,signZ+.09f),4,H);cyl(o,d,signX-1.25f,signZ+.05f,.055f,-1,1.75f,3,H);cyl(o,d,signX+1.25f,signZ+.05f,.055f,-1,1.75f,3,H);
 return H;}
float wireCov(V o,V d,float tmax,float px){float cov=0;float xs[4]={-.98f,.98f,-.66f,.66f};float ys[4]={8.55f,8.55f,7.72f,7.72f};for(int k=0;k<4;k++){// ray vs near-vertical-plane x = X0 -.012 z
  float a=poleX+xs[k];float t=(a-.012f*o.z-o.x)/(d.x+.012f*d.z);if(!(t>0)||t>tmax)continue;V p=o+d*t;if(p.z<-2.2f||p.z>180)continue;float q=fr((p.z-11)/13.f);float y=ys[k]-1.0f*4*q*(1-q);float dist=fabsf(p.y-y);// projected width
  float w=.018f+px*t*.45f;float sl=fabsf(d.x+.012f*d.z)/sqrtf(dot(d,d));float c=cl(1-dist*max(.05f,1.f)/(w))*cl(.018f/(px*t)*2.2f,.08f,1);(void)sl;cov=max(cov,c);}return cov;}
V shade(V o,V d,const Hit&H,float px){V p=H.p,n=H.n;V L=moonD;float nl=cl(dot(n,L));V amb=day?hex(0xa8d8f5):hex(0x2d7fb0);
 if(H.m==1){V b=day?hex(0xd9e6ee):hex(0x3b7ea8);V c=b*(amb*.75f+V(nl*.8f))+ (day?V(0):hex(0x8fdcd8)*.05f);if(p.y>1.5f)c=c*1.35f;return mix(c,day?hex(0xcdf0ff):hex(0x79cfd0),.30f);}
 if(H.m==2){float u=H.u,v=H.v;V c=day?hex(0xe9f2f7):hex(0x7fb6d6);c=c*(.55f+.5f*v);if(n.z<0){bool dr=fabsf(fr(u*3.f)-.5f)<.085f;if(v>.05f&&v<.17f)c=day?hex(0x2f9bff):hex(0x9dff4a)*.9f;if(v>.42f&&v<.80f){float q=fr(u*12.f);if(q>.12f&&q<.88f&&!dr){float fl=.75f+.5f*h3((int)(u*12)+(int)(p.x*.11f+99)*31,2,9);c=day?hex(0x24527c)*1.2f+hex(0xbfe9ff)*(.5f*v):hex(0xffdf9a)*(2.0f*fl);} }if(dr&&v<.86f&&v>.17f){c=c*.82f;if(v>.46f&&v<.78f&&fabsf(fabsf(fr(u*3.f)-.5f)-.042f)<.026f)c=day?hex(0x24527c):hex(0xffdf9a)*1.7f;}}
  if(n.y>0)c=c*1.3f;return mix(c,day?hex(0xcdf0ff):hex(0x79cfd0),.12f);}
 if(H.m==3){V c=(day?hex(0x5d7488):hex(0x0c2350))*(amb+V(nl));float f=1-expf(-H.t*.011f);return mix(c,day?hex(0xcdf0ff):hex(0x8fdcd8),f*.85f);}
 if(H.m==4){if(n.z<0){V t=signT(H.u,1-H.v);return t*(day?.98f:1.35f);}return hex(0x8fb4c8)*.6f;}
 return V(1,0,1);}
V world(V o,V d,float px,bool stars){Hit H=trace(o,d);V c=H.t<1e8?shade(o,d,H,px):sky(d,stars);if(d.y>-.5f){float w=wireCov(o,d,H.t,px);c=mix(c,day?hex(0x4f6b82):hex(0x0b2150),w*.9f);}return c;}
int main(int ac,char**av){ // out W H spp day f horizon moonx moony
 const char*out=av[1];int W=atoi(av[2]),HH=atoi(av[3]),spp=atoi(av[4]);day=atoi(av[5]);float f=atof(av[6]),hz=atof(av[7]);float mx=atof(av[8]),my=atof(av[9]);for(int i=10;i<ac;i++){string s=av[i];auto e=s.find('=');string k=s.substr(0,e);float v=atof(s.c_str()+e+1);if(k=="trainX")trainX=v;if(k=="signX")signX=v;if(k=="signZ")signZ=v;if(k=="poleX")poleX=v;if(k=="platZ")platZ=v;if(k=="fujiX")fujiX=v;if(k=="fujiH")fujiH=v;if(k=="fujiW")fujiW=v;if(k=="railZ")railZ=v;}
 // f, hz, mx, my in fractions of H / W
 moonD=norm(V((mx-.5f)*W/(f*HH),(hz-my)/f,1));loadSign("sign.bin");buildClouds(11,W>HH);buildPano();
 V cam(0,2.4f,0);vector<float> I(W*HH*3);float px=1/(f*HH);int n=max(1,(int)roundf(sqrtf(spp)));
 #pragma omp parallel for schedule(dynamic,4)
 for(int j=0;j<HH;j++)for(int i=0;i<W;i++){V S(0);for(int s=0;s<n*n;s++){float jx=((s%n)+h3(i,j,s*2))/n,jy=((s/n)+h3(i,j,s*2+1))/n;V d=norm(V((i+jx-W*.5f)/(f*HH),(hz*HH-(j+jy))/(f*HH),1));V c;
   float tp=d.y<0?(platY-cam.y)/d.y:1e9;V pp=cam+d*tp;float tw=d.y<0?(0-cam.y)/d.y:1e9;Hit H=trace(cam,d);
   if(tp<1e8&&pp.z<platZ){// the platform: gloss tiles, the yellow strip
     float g=.86f;float X=pp.x/g+.5f,Z=(platZ-pp.z)/g;int ix=floorf(X),iz=floorf(Z);float ux=fr(X),uz=fr(Z);bool wt=(ix+iz)&1;V A=day?(wt?hex(0xffffff):hex(0x8fd0f0)):(wt?hex(0xcfeef6):hex(0x12408a));
     float gw=.012f+px*tp*.6f;float gr=max(max(ss(gw,0,min(ux,1-ux)),0.f),ss(gw*1.6f,0,min(uz,1-uz)));V nn(0,1,0);
     float R0=.05f;bool yel=Z>1.0f&&Z<2.0f;if(Z<.22f){A=day?hex(0xffffff):hex(0xe6fbff);gr=0;if(Z>.2f)A=A*.6f;}
     if(yel){A=day?hex(0xffd43a):hex(0xf2c94a);float a=fr(X*6)-.5f,b=fr(Z*6)-.5f;float r=sqrtf(a*a+b*b);float bump=ss(.36f,.22f,r);A=A*(.78f+.34f*bump);if(r<.36f)nn=norm(V(a*1.2f*bump,1,-b*1.2f*bump));gr=max(gr,0.f);}
     float wob=.006f;nn=norm(nn+V((vn(V(pp.x*3,0,pp.z*3))-.5f)*wob,0,(vn(V(pp.x*3,5,pp.z*3))-.5f)*wob));
     V r=d-nn*(2*dot(d,nn));if(r.y<0.01f)r.y=.01f;r=norm(r);V rc=world(pp+V(0,.002f,0),r,px,false);float md=acosf(cl(dot(r,moonD),-1,1));rc=rc+hex(day?0xffffff:0xe9fbff)*(ss(.17f,.13f,md)*(day?.8f:1.1f));
     float Fz=R0+(1-R0)*powf(1-cl(-dot(d,nn)),5.f);if(yel)Fz*=.6f;V amb=day?V(.80,.86,.92):V(.20,.36,.52);float nl=cl(dot(nn,moonD));V dif=A*(amb*.72f+V(1)*(nl*(day?.42f:.40f)));dif=mix(dif,dif*.42f,gr);c=dif*(1-Fz)+rc*min(1.f,Fz+ (yel?.02f:.16f));}
   else if(H.t<tw&&H.t<1e8){c=shade(cam,d,H,px);float w=wireCov(cam,d,H.t,px);c=mix(c,day?hex(0x4f6b82):hex(0x0b2150),w*.9f);}
   else if(tw<2500){V q=cam+d*tw;float fall=1/(1+tw*.035f);V k(q.x*1.6f,0,q.z*.9f);float e=.06f;auto hgt=[&](V a){return fbm(a,3)+.22f*fall*fbm(a*3.1f+V(9),2);};float h0=hgt(k),hx=hgt(k+V(e,0,0)),hz_=hgt(k+V(0,0,e));float am=(day?.017f:.019f)*fall+.0012f;V nn=norm(V(-(hx-h0)/e*am,1,-(hz_-h0)/e*am));V r=d-nn*(2*dot(d,nn));if(r.y<.004f)r.y=.004f;r=norm(r);V rc=world(q+V(0,.002f,0),r,px,false);
     float Fz=.04f+.96f*powf(1-cl(-dot(d,nn)),4.f);V deep=day?mix(hex(0x18a7c9),hex(0x8ff0ea),cl(h0*.7f)):mix(hex(0x06315f),hex(0x0f7f97),cl(h0*.8f));c=deep*(1-Fz)+rc*(Fz*.96f);
     float az=atan2f(d.x,d.z)-atan2f(moonD.x,moonD.z);float gl=expf(-az*az*42)*powf(cl(vn(V(q.x*2.2f,2,q.z*1.1f))*1.3f-.30f),4.f)*2.2f*fall;c=c+(day?V(1):hex(0xdffaff))*gl;c=mix(c,day?hex(0xd8f7ff):hex(0xa9e6dc),.55f*(1-expf(-tw*.0045f)));}
   else c=world(cam,d,px,true);
   S=S+c;}
  float*q=&I[(j*W+i)*3];q[0]=S.x/(n*n);q[1]=S.y/(n*n);q[2]=S.z/(n*n);}
 FILE*o=fopen(out,"wb");int wh[2]={W,HH};fwrite(wh,4,2,o);fwrite(I.data(),4,I.size(),o);fclose(o);return 0;}
