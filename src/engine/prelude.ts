// Giac definitions that give the handheld's function names (nSolve, normCdf…)
// their usual meaning. Run once when the engine starts.
export const PRELUDE: string[] = [
  "angle_radian:=1",
  "complex_mode:=0",
  // logs: the handheld's log( is base 10, with an optional base
  "tlog(x,b=10):=if b==10 then log10(x) else logb(x,b) fi",
  // number tools
  "iPart(x):=trunc(x)",
  "fPart(x):=x-trunc(x)",
  "tmod(a,b):=a-b*floor(a/b)",
  "remain(a,b):=a-b*trunc(a/b)",
  "ceiling(x):=ceil(x)",
  "propFrac(x):=propfrac(x)",
  "getNum(x):=numer(x)",
  "getDenom(x):=denom(x)",
  "real(z):=re(z)",
  "imag(z):=im(z)",
  "angle(z):=arg(z)",
  // algebra
  "nSolve(e,v):=fsolve(e,v)",
  "polyRoots(p,v):=sort(evalf(solve(p,v)))",
  "cPolyRoots(p,v):=evalf(csolve(p,v))",
  // calculus
  "nDeriv(f,v):=evalf(subst(diff(f,left(v)),v))",
  "arcLen(f,v,a,b):=evalf(integrate(sqrt(1+diff(f,v)^2),v,a,b))",
  // probability & distributions
  "randInt(a,b):=a+rand(b-a+1)",
  "randNorm(m,s):=randnorm(m,s)",
  "normPdf(x,m=0,s=1):=normald(m,s,x)",
  "normCdf(a,b,m=0,s=1):=evalf(normal_cdf(m,s,a,b))",
  "invNorm(p,m=0,s=1):=normal_icdf(m,s,p)",
  "binomPdf(n,p,x=undef):=if x==undef then seq(binomial(n,k,p),k,0,n) else binomial(n,x,p) fi",
  "binomCdf(n,p,a,b=undef):=if b==undef then binomial_cdf(n,p,a) else binomial_cdf(n,p,a,b) fi",
  "poissPdf(l,x):=poisson(l,x)",
  "poissCdf(l,a,b=undef):=if b==undef then poisson_cdf(l,a) else poisson_cdf(l,b)-poisson_cdf(l,a-1) fi",
  // statistics
  "stDevSamp(l):=stddevp(l)",
  "stDevPop(l):=stddev(l)",
  "varSamp(l):=stddevp(l)^2",
  "varPop(l):=stddev(l)^2",
  "qans:=0",
];

/** Names the app defines itself; hidden from the var list. */
export const INTERNAL_NAMES = new Set(
  PRELUDE.map((d) => d.split(/[(:]/)[0]).concat(["qres", "qans", "angle_radian", "complex_mode"]),
);
