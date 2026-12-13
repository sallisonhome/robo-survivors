import json, os, shutil, sys, tempfile, time
tmp=tempfile.mkdtemp(); f=os.path.join(tmp,'scores.json'); json.dump([{'initials':'A%02d'%i,'score':113000+i*1000,'wave':3,'level':3,'timestamp':1775000000000+i} for i in range(200)],open(f,'w'))
os.environ['RS_SCORES_FILE']=f; os.environ['RS_ANALYTICS_DB']=os.path.join(tmp,'a.db'); os.environ['RS_COOKIE_SECURE']='0'
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from fastapi.testclient import TestClient
import leaderboard as lb
c=TestClient(lb.app)
before=c.get('/api/scores').json()['scores']
r=c.post('/api/scores',json={'initials':'TST','score':3075,'wave':1,'level':2}).json()
after=c.get('/api/scores').json()['scores']
kept=[s for s in after if s['initials']=='TST']
print('submit low score ->', r, '| on board:', bool(kept), '| list size', len(before), '->', len(after))
top=c.post('/api/scores',json={'initials':'TOP','score':9999999,'wave':99,'level':50}).json(); print('submit record ->', top)
now=int(time.time()*1000)
old=[{'initials':'OLD','score':10,'wave':1,'level':1,'timestamp':now-9*86400000}]+[{'initials':'NEW','score':20,'wave':1,'level':1,'timestamp':now-7*86400000}]
kept=lb.retain_scores(json.load(open(f))+old, now)
print('9-day-old low score kept:', any(s['initials']=='OLD' for s in kept), '| 7-day-old low score kept:', any(s['initials']=='NEW' for s in kept))
print('all-time top 200 preserved:', [s['score'] for s in sorted(kept,key=lambda s:-s['score'])[:200]] == [s['score'] for s in sorted(json.load(open(f)),key=lambda s:-s['score'])[:200]])
print('sorted desc:', all(a['score']>=b['score'] for a,b in zip(after,after[1:])))
many=[{'initials':'R','score':i,'wave':1,'level':1,'timestamp':now} for i in range(7000)]
print('recent cap:', len(lb.retain_scores(many, now)), '(<= 200+5000)')
