/* Measures the house edge of Casino Hold’em when every hand is played the best way. Too much work for JavaScript, so it is not
   part of npm test:  gcc -O3 -march=native -o holdem tests/holdem-edge.c -lm && ./holdem 1 1000000000 30000
   It plays random deals always calling, then works out exactly how much folding the bad ones saves. */
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <math.h>
#include <string.h>
typedef uint64_t u64;typedef uint32_t u;
static u64 S0=88172645463325252ULL;static inline u64 rn(){S0^=S0<<13;S0^=S0>>7;S0^=S0<<17;return S0*2685821657736338717ULL;}
static uint8_t STR[8192];static uint16_t T5[8192];
static inline int hb(u x){return 31-__builtin_clz(x);}
static u top5(u m){while(__builtin_popcount(m)>5)m&=m-1;return m;}
// c: rank 0..12 (2..A) + 13*suit, as four 13-bit suit masks in a u64 (16 bits each)
static inline u ev(u64 m){u a=m&0x1fff,b=(m>>16)&0x1fff,c=(m>>32)&0x1fff,d=(m>>48)&0x1fff;
 u or_=a|b|c|d;u f=__builtin_popcount(a)>4?a:__builtin_popcount(b)>4?b:__builtin_popcount(c)>4?c:__builtin_popcount(d)>4?d:0;
 if(f&&STR[f])return (8u<<26)|STR[f];
 u four=a&b&c&d;if(four){u r=1u<<hb(four);return(7u<<26)|(hb(four)<<4)|hb(or_&~r);}
 u three=((a&b)|(c&d))&((a&c)|(b&d))&((a&d)|(b&c)|(a&b)|(c&d)); // corrected below
 three=(a&b&c)|(a&b&d)|(a&c&d)|(b&c&d);
 u two=(a&b)|(a&c)|(a&d)|(b&c)|(b&d)|(c&d);
 if(three){int t=hb(three);u rest=two&~(1u<<t);if(rest)return(6u<<26)|(t<<4)|hb(rest);}
 if(f)return(5u<<26)|T5[f];
 if(STR[or_])return(4u<<26)|STR[or_];
 if(three){int t=hb(three);u r=or_&~(1u<<t);int x=hb(r);r&=~(1u<<x);return(3u<<26)|(t<<8)|(x<<4)|hb(r);}
 if(two){int x=hb(two);u r=two&~(1u<<x);if(r){int y=hb(r);return(2u<<26)|(x<<8)|(y<<4)|hb(or_&~(1u<<x)&~(1u<<y));}
  u k=or_&~(1u<<x);while(__builtin_popcount(k)>3)k&=k-1;return(1u<<26)|(x<<13)|k;}
 return T5[or_];}
#define FOURS ((1u<<26)|(2u<<13))
static double pay(u v){int k=v>>26;if(k==8)return (v&255)==13?100:20;if(k==7)return 10;if(k==6)return 3;if(k==5)return 2;return 1;}
static inline double res(u p,u d){if(d<FOURS)return pay(p);if(p>d)return pay(p)+2;return p==d?0:-3;}
int main(int ac,char**av){int seed=atoi(av[1]);long A=atol(av[2]);int B=atoi(av[3]);S0+=seed*0x9E3779B97F4A7C15ULL;for(int i=0;i<20;i++)rn();
 for(u m=0;m<8192;m++){T5[m]=top5(m);STR[m]=0;for(int t=12;t>=4;t--)if(((m>>(t-4))&31)==31){STR[m]=t+1;break;}if(!STR[m]&&(m&0x100f)==0x100f)STR[m]=4;}
 u64 C[52];for(int i=0;i<52;i++)C[i]=1ULL<<((i/13)*16+i%13);
 double s=0,q=0;int d[52];for(int i=0;i<52;i++)d[i]=i;
 for(long n=0;n<A;n++){for(int i=0;i<9;i++){int j=i+((rn()>>32)*(u64)(52-i)>>32);int t=d[i];d[i]=d[j];d[j]=t;}
  u64 b=C[d[4]]|C[d[5]]|C[d[6]]|C[d[7]]|C[d[8]];double r=res(ev(b|C[d[0]]|C[d[1]]),ev(b|C[d[2]]|C[d[3]]));s+=r;q+=r*r;}
 double al=s/A,se1=sqrt((q/A-al*al)/A);
 double g=0,g2=0;long folds=0;
 for(int n=0;n<B;n++){for(int i=0;i<5;i++){int j=i+((rn()>>32)*(u64)(52-i)>>32);int t=d[i];d[i]=d[j];d[j]=t;}
  u64 me=C[d[0]]|C[d[1]],fl=C[d[2]]|C[d[3]]|C[d[4]];double tot=0;long k=0;
  // a quick look first: hands far from the line don't need the exact count
  double qk=0;for(int z=0;z<600;z++){int e[4];for(int i=0;i<4;i++){again:e[i]=5+((rn()>>32)*47ULL>>32);for(int j=0;j<i;j++)if(e[j]==e[i])goto again;}u64 b=fl|C[d[e[0]]]|C[d[e[1]]];qk+=res(ev(b|me),ev(b|C[d[e[2]]]|C[d[e[3]]]));}
  if(qk/600>0.2)continue;
  for(int i=5;i<52;i++)for(int j=i+1;j<52;j++){u64 b=fl|C[d[i]]|C[d[j]];u p=ev(b|me);for(int x=5;x<52;x++){if(x==i||x==j)continue;for(int y=x+1;y<52;y++){if(y==i||y==j)continue;tot+=res(p,ev(b|C[d[x]]|C[d[y]]));k++;}}}
  double e=tot/k;if(e<-1){double v=-1-e;g+=v;g2+=v*v;folds++;}}
 double gm=g/B,se2=sqrt((g2/B-gm*gm)/B);
 printf("always call %.5f (se %.5f)  gain from folding %.5f (se %.5f) folds %.4f  EDGE %.5f +- %.5f\n",-al,se1,gm,se2,(double)folds/B,-(al+gm),2*sqrt(se1*se1+se2*se2));}
