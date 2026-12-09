// Giac definitions for the Finance menu: TVM, amortisation, cash flows,
// interest conversion and days between dates, with the handheld's names and
// argument order. Optional arguments left empty (",,") arrive as undef.
//   j  = interest rate per payment period
//   pa = payment at: 0 end, 1 beginning
export const FINANCE_PRELUDE: string[] = [
  "qd(x,d):=when(x==undef,d,x)",
  "qrate(r,ppy,cpy):=evalf((1+r/(100*cpy))^(cpy/ppy)-1)",
  // the TVM equation: PV·(1+j)^N + Pmt·(1+j·pa)·((1+j)^N−1)/j + FV = 0
  "qtvm(j,n,pv,pm,fv,pa):={if j==0 then return pv+pm*n+fv; fi; return pv*(1+j)^n+pm*(1+j*pa)*((1+j)^n-1)/j+fv;}",
  "tvmFV(n,r,pv,pm,ppy=1,cpy=undef,pa=0):={local j; ppy:=qd(ppy,1); j:=qrate(r,ppy,qd(cpy,ppy)); return evalf(-qtvm(j,n,pv,pm,0,qd(pa,0)));}",
  "tvmPV(n,r,pm,fv,ppy=1,cpy=undef,pa=0):={local j; ppy:=qd(ppy,1); j:=qrate(r,ppy,qd(cpy,ppy)); return evalf(-qtvm(j,n,0,pm,qd(fv,0),qd(pa,0))/(1+j)^n);}",
  "tvmPmt(n,r,pv,fv,ppy=1,cpy=undef,pa=0):={local j; ppy:=qd(ppy,1); pa:=qd(pa,0); j:=qrate(r,ppy,qd(cpy,ppy)); return evalf(-qtvm(j,n,pv,0,qd(fv,0),pa)/qtvm(j,n,0,1,0,pa));}",
  "tvmN(r,pv,pm,fv,ppy=1,cpy=undef,pa=0):={local j,a; ppy:=qd(ppy,1); fv:=qd(fv,0); j:=qrate(r,ppy,qd(cpy,ppy)); if j==0 then return evalf(-(pv+fv)/pm); fi; a:=pm*(1+j*qd(pa,0)); return evalf(ln((a-fv*j)/(a+pv*j))/ln(1+j));}",
  "tvmI(n,pv,pm,fv,ppy=1,cpy=undef,pa=0):={local c,j; ppy:=qd(ppy,1); c:=qd(cpy,ppy); j:=fsolve(qtvm(qx,n,pv,pm,qd(fv,0),qd(pa,0)),qx=0.01); return evalf(100*c*((1+j)^(ppy/c)-1));}",
  // amortisation: rows of [payment, interest, principal, balance], rounded like the handheld
  "qamort(np,n,r,pv,pm,fv,ppy,cpy,pa,rv):={local j,b,k,it,pr,m; fv:=qd(fv,0); ppy:=qd(ppy,1); cpy:=qd(cpy,ppy); pa:=qd(pa,0); rv:=qd(rv,2); j:=qrate(r,ppy,cpy); if pm==undef then pm:=round(tvmPmt(n,r,pv,fv,ppy,cpy,pa),rv); fi; b:=evalf(pv); m:=[]; for k from 1 to np do if pa==1 and k==1 then it:=0; else it:=round(-b*j,rv); fi; pr:=round(pm-it,rv); b:=round(b+pr,rv); m:=append(m,[k,it,pr,b]); od; return m;}",
  "amortTbl(np,n,r,pv,pm=undef,fv=0,ppy=1,cpy=undef,pa=0,rv=2):=qamort(np,n,r,pv,pm,fv,ppy,cpy,pa,rv)",
  "bal(np,n,r,pv,pm=undef,fv=0,ppy=1,cpy=undef,pa=0,rv=2):=qamort(np,n,r,pv,pm,fv,ppy,cpy,pa,rv)[np-1,3]",
  "sumInt(a,b,n,r,pv,pm=undef,fv=0,ppy=1,cpy=undef,pa=0,rv=2):=sum(col(qamort(b,n,r,pv,pm,fv,ppy,cpy,pa,rv),1)[a-1..b-1])",
  "sumPrn(a,b,n,r,pv,pm=undef,fv=0,ppy=1,cpy=undef,pa=0,rv=2):=sum(col(qamort(b,n,r,pv,pm,fv,ppy,cpy,pa,rv),2)[a-1..b-1])",
  // cash flows (an optional frequency list repeats each cash flow)
  "qcfl(l,f):={if f==undef then return l; fi; return flatten(seq(seq(l[k],f[k]),k,0,size(l)-1));}",
  "npv(r,c0,l,f=undef):={local x,k; x:=qcfl(l,f); return evalf(c0+sum(x[k]/(1+r/100)^(k+1),k,0,size(x)-1));}",
  "irr(c0,l,f=undef):={local x,k; x:=qcfl(l,f); return fsolve(c0+sum(x[k]/(1+qy/100)^(k+1),k,0,size(x)-1),qy=10);}",
  "mirr(fr,rr,c0,l,f=undef):={local x,k,n,p,q; x:=prepend(qcfl(l,f),c0); n:=size(x)-1; p:=0; q:=0; for k from 0 to n do if x[k]<0 then p:=p+x[k]/(1+fr/100)^k; else q:=q+x[k]*(1+rr/100)^(n-k); fi; od; return evalf(100*((-q/p)^(1/n)-1));}",
  // interest conversion
  "eff(r,c):=evalf(100*((1+r/(100*c))^c-1))",
  "nom(r,c):=evalf(100*c*((1+r/100)^(1/c)-1))",
  // days between dates, MM.DDYY or DDMM.YY, years 1950–2049
  "qday(y,m,d):={local y2,er,yo,dy; y2:=y-when(m<=2,1,0); er:=floor(y2/400); yo:=y2-er*400; dy:=floor((153*(m+when(m>2,-3,9))+2)/5)+d-1; return er*146097+yo*365+floor(yo/4)-floor(yo/100)+dy;}",
  "qdate(t):={local ip,fr,d,m,y; ip:=floor(t); if ip>=100 then d:=floor(ip/100); m:=ip-100*d; y:=round((t-ip)*100); else m:=ip; fr:=round((t-ip)*10000); d:=floor(fr/100); y:=fr-100*d; fi; y:=when(y<50,2000+y,1900+y); return qday(y,m,d);}",
  "dbd(a,b):=qdate(b)-qdate(a)",
];
