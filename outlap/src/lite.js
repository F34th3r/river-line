// Surface shaders for phones: the same road, verges and hills as in world.js with a quarter of the texture reads.
// uNq is the baked noise from gfx.js: R value noise (64 cells), G and B four octaves (32 cells), A broad noise (16 cells).
export const ROAD_LITE = /* glsl */`
  float s=vST.x,t=vST.y,lap=mod(s,uTrkI.x);vec4 k0=trk(s,0.);float W=k0.x,at=abs(t),e=at-W;bool left=t>0.;vec4 sd=trk(s,left?1.:2.);float fT=fwidth(t)*.7+.001,fS=fwidth(s)*.7+.001;vec2 uv=wpos.xz;float dist=length(wpos-cameraPosition),near=smoothstep(60.,8.,dist);
  float rl=t-k0.y;vec4 N1=texture2D(uNq,uv*.0016),N2=texture2D(uNq,uv*.0106),N3=texture2D(uNq,uv*.0453),K=texture2D(uNq,vec2(t*.172,s*.00033)),J=texture2D(uNq,vec2(rl*.078+.3,s*.00027));
  float n1=N2.r,n2=N3.r,mac=N1.g,mid=N2.g;
  // which surface is it?
  float isR=smoothstep(fT,-fT,e),pit=(!left&&lap>95.&&lap<705.)?1.:0.,isO=sd.x>.4?smoothstep(.12+fT,-.12-fT,e-sd.x+(n2-.5)*.22*(1.-pit)):0.,isA=max(isR,isO);
  float gv=sd.z>1.?smoothstep(-.22,.22,e-sd.y+(n2-.5)*.7)*smoothstep(.22,-.22,e-sd.z+(n1-.5)*1.3):0.;bool A=isA>.5,G=!A&&gv+(N3.a-.5)*.3>.5;
  float ly=A?0.:G?3.:1.;vec2 u1=uv*(A?1.55:G?.62:.45),u2=A?mat2(.8,.6,-.6,.8)*uv*.41+.31:G?uv*.17+.4:mat2(.6,.8,-.8,.6)*uv*.13;
  vec4 nm=texture(tNm,vec3(u1,ly));vec3 c1=texture(tAl,vec3(u1,ly)).rgb,c2=texture(tAl,vec3(u2,ly)).rgb,col;float rg;vec2 dn=nm.rg*2.-1.;gLn=vec4(0.);
  if(A){
    vec3 asp=mix(c1,c2,.40)*vec3(.74,.735,.75);float strk=K.r,wl=0.;asp*=(.80+.42*mac)*(.93+.14*mid)*(.90+.13*strk+.09*K.a);
    float cell=floor(lap/64.),hc=h12(vec2(cell,3.7)),lm=mod(lap,64.),lane=step(.72,hc)*step(abs(t-(hc-.86)*W*3.),W*.42)*step(12.,lm)*step(lm,30.+20.*hc);asp*=1.-lane*.24;asp*=1.-.38*ln(at-W*.36,.012,fT)*near;
    float ar=abs(rl),crn=clamp(abs(k0.z)*.9,0.,1.),hot=clamp(.52+.5*k0.w+.45*crn,0.,1.),db=ar-.82;float rub=clamp((.62*exp(-rl*rl*.294)+.38*exp(-db*db*10.))*hot*(.72+.5*(strk-.5)+.35*(J.a-.5)),0.,1.);
    asp*=1.-.70*rub;rg=.93-.30*rub-.10*(1.-nm.b)-lane*.05;
    if(near>.02&&crn>.05){float marb=smoothstep(.80,.97,h12(floor(uv*26.)))*smoothstep(1.6,3.2,ar)*smoothstep(7.,3.4,ar)*crn*near;asp*=1.-.5*marb;}
    float sk=smoothstep(.72,.93,J.r)*smoothstep(3.6,1.2,ar)*smoothstep(.12,.5,k0.w);asp*=1.-.45*sk;rg-=.12*sk;
    // white paint
    float wear=smoothstep(.12,.55,n2*.55+n1*.55+.12);wl=ln(at-(W-.13),.075,fT);float g=uTrkI.y-6.-lap;
    if(g>-9.&&g<168.){float k=floor(g/8.),d=g-k*8.,xc=(mod(k,2.)<.5?1.:-1.)*W*.47;if(k>=0.&&k<20.){float b=ln(d-.1,.075,fS)*ln(t-xc,1.32,fT),c=ln(abs(t-xc)-1.25,.07,fT)*ln(d-.65,.62,fS);wl=max(wl,max(b,c));}wl=max(wl,ln(lap-uTrkI.y,.22,fS));}
    wl*=step(e,0.);asp=mix(asp,vec3(.66,.65,.62)*(.82+.2*n2)*(1.-.4*rub),wl*mix(.55,.96,wear));rg=mix(rg,.62,wl);
    // run-off paint and pit lane
    if(isO>0.&&e>0.){ asp*=1.12;rg=.95-.1*(1.-nm.b);
      if(pit>.5){float q=ln(e-5.3,.06,fT)+ln(e-10.6,.06,fT)*step(.5,fract(lap/2.4))+ln(e-9.2,.05,fT);vec3 con=vec3(.30,.29,.27)*(.82+.3*mac+.12*n2);con*=1.-.35*max(ln(mod(lap,5.)-2.5,.012,fS),ln(mod(e,5.)-2.5,.012,fT))*near;asp=mix(asp,con,smoothstep(13.9,14.1,e)*step(e,20.6));if(e>4.6)asp=mix(asp,vec3(.62),clamp(q,0.,1.)*.8);}
      else if(sd.x>7.){float b=mod(e-1.6,3.2),on=smoothstep(-fT,fT,b)*smoothstep(fT,-fT,b-1.5)*smoothstep(1.55,1.65,e)*smoothstep(sd.x-1.2,sd.x-1.4,e);vec3 pc=mix(vec3(.018,.115,.135),vec3(.52,.47,.38),mod(floor((e-1.6)/3.2),2.));asp=mix(asp,pc*(.75+.35*n2),on*(.50+.38*wear));rg=mix(rg,.72,on);} }
    col=asp;dn*=.55;gAO=1.;gSpec=1.;
    if(uLine.x>.5){float ds=mod(lap-uLine.y+uTrkI.x,uTrkI.x);if(ds<190.&&ds>3.&&ar<1.){float vt=trk(s,3.).z*mix(1.,.80,uWet),ov=uLine.z-vt,ch=mod(lap+ar*1.1,3.2);float a=smoothstep(.40+fT,.40-fT,ar)*smoothstep(0.,fS*2.,ch)*smoothstep(1.5,1.5-fS*2.,ch)*smoothstep(190.,120.,ds)*smoothstep(3.,9.,ds);a*=uLine.w>.5?1.:max(clamp(k0.w*3.,0.,1.),clamp(abs(k0.z)*1.6,0.,1.));vec3 lc=ov>0.?mix(vec3(.95,.62,.05),vec3(.95,.06,.03),smoothstep(0.,9.,ov)):mix(vec3(.95,.62,.05),vec3(.06,.62,.22),smoothstep(0.,-5.,ov));gLn=vec4(lc,a*.50);}}
  } else if(G){ // raked gravel
    col=mix(c1,c2,.35)*vec3(.98,.90,.78)*(.80+.4*mac)*(1.+.06*sin(e*9.+n1*2.)*near);dn*=.95;rg=.92;gAO=1.;gSpec=uWet*.5;gTrans=0.;
  } else { // mown grass, drier further out, soil at the edge
    vec3 gr=mix(c1,c2,.4)*mix(.90,1.10,smoothstep(-.25,.25,sin(e*1.55+.6)));float dry=smoothstep(.42,.75,N1.b+.25*(n1-.5));gr=mix(gr,gr*vec3(1.75,1.28,.95)+.012,dry*.55);gr*=.72+.55*mid;gr=mix(gr,c2.ggg*vec3(1.05,1.0,.62),smoothstep(5.,14.,e+4.*n1)*.34);
    float dirt=smoothstep(.95,.0,e-max(sd.x,0.)+.5*(n2-.5))*smoothstep(.25,.75,n1+.2);col=mix(gr,vec3(.155,.125,.088)*(.7+.6*n2),dirt*.75*step(.0,e));
    rg=.96;gAO=.86+.28*nm.b;gSpec=uWet*.5;gTrans=.5;gTransCol=col*vec3(1.2,1.2,.55);
  }
  // soft edge between tarmac and grass
  if(isA>.004&&isA<.996){vec3 o=textureLod(tAl,vec3(.5,.5,A?1.:0.),9.).rgb*(A?1.05:.80);col=mix(A?o:col,A?col:o,isA);}
  gDN=dn*mix(.35,1.,near);gRg=rg;
  if(uWet>0.){float pud=smoothstep(.50,.72,texture2D(uNq,uv*.00375+vec2(.16,.03)).b+.06*smoothstep(W-1.2,W,at)-.06),a=A?1.:0.;gWetK=uWet*(a*(.45+.55*pud)+(1.-a)*.35);col*=1.-.55*gWetK*(A?1.:.6);gRg=mix(gRg,mix(.34,.045,pud),uWet*a);gDN*=1.-uWet*a*(.35+.62*pud);
    if(uRain>0.&&A&&dist<26.){vec2 q=uv*3.4,c=floor(q);vec2 r=h22(c),o=fract(q)-.25-.5*r;float ph=fract(uTime*1.3+r.x*7.),R=ph*.42,d=length(o),w=exp(-pow((d-R)*26.,2.))*(1.-ph);gDN+=o/max(d,.01)*w*.30*uRain*smoothstep(26.,10.,dist);}}
  else gWetK=0.;
  diffuseColor.rgb=col;`;
export const TERRAIN_LITE = /* glsl */`
  vec2 uv=wpos.xz;float dist=length(wpos-cameraPosition),sl=1.-toWorldDir(normalize(vNormal)).y,near=smoothstep(260.,40.,dist);
  vec4 T1=texture2D(uNq,uv*.000163),T2=texture2D(uNq,uv*.00066+.12);float a=T1.g,b=T2.g,c=texture2D(uNq,uv*.0048).r;
  vec3 m1=texture2D(tM,uv*.115).rgb,m2=texture2D(tM,mat2(.8,.6,-.6,.8)*uv*.031).rgb,col=mix(m1,m2,.45)*(.72+.55*b);
  col=mix(col,m2.ggg*vec3(.72,.90,.36)*(.8+.4*c),smoothstep(.45,.68,a+.25*(b-.5))*.75);
  float far=length(uv-vec2(140.,-215.));
  if(far>700.){ // fields in the valley, woods on the far hills
    vec2 wf=uv/210.+.35*vec2(T1.r,T1.a),id=floor(wf),f=fract(wf);float h=h12(id+11.),fld=smoothstep(.10,.03,sl)*smoothstep(760.,1050.,far)*step(.34,h);
    if(fld>0.){float an=h*6.28,row=sin(dot(uv,vec2(cos(an),sin(an)))*(h>.7?2.1:.9));vec3 fc=h>.78?vec3(.30,.215,.085):h>.60?vec3(.115,.135,.045):h>.47?vec3(.165,.115,.075):vec3(.21,.185,.075);fc*=.86+.22*row*smoothstep(900.,250.,dist)+.2*(b-.5);float bd=smoothstep(.0,.03,min(min(f.x,1.-f.x),min(f.y,1.-f.y)));col=mix(col,fc,fld*bd*.9);col=mix(col,vec3(.045,.060,.022),fld*(1.-bd)*.8);}
  }
  float w=smoothstep(.50,.60,T1.b+.10*(b-.5))*smoothstep(1500.,2100.,far);col=mix(col,vec3(.040,.055,.022)*(.65+.8*c*b*2.),w);
  col=mix(col,vec3(.25,.215,.165)*(.6+.6*c),smoothstep(.10,.30,sl+.06*(c-.5)));gDN=(texture2D(tMn,uv*.115).rg*2.-1.)*near*.9;col*=1.-.30*uWet;gTrans=.32*(1.-w);gTransCol=col*vec3(1.1,1.1,.6);diffuseColor.rgb=col;`;
