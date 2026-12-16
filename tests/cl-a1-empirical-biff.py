"""Read numeric and cached formula cells of a BIFF8 workbook, without modifying it."""
import struct as st
from pathlib import Path

def workbook_stream(path):
 b=Path(path).read_bytes(); assert b[:8]==bytes.fromhex('d0cf11e0a1b11ae1')
 u=lambda p:st.unpack_from('<I',b,p)[0]; S=1<<st.unpack_from('<H',b,30)[0]
 def sector(i): return b[(i+1)*S:(i+2)*S]
 fat_ids=[u(76+4*i) for i in range(109) if u(76+4*i)<0xfffffffa]; nxt=u(68)
 for _ in range(u(72)):
  d=st.unpack('<'+'I'*(S//4),sector(nxt));fat_ids.extend(x for x in d[:-1] if x<0xfffffffa);nxt=d[-1]
 fat=[x for j in fat_ids for x in st.unpack('<'+'I'*(S//4),sector(j))]
 def chain(i):
  out=[];seen=set()
  while i<0xfffffffa:
   if i in seen or i>=len(fat):raise ValueError('invalid OLE chain')
   seen.add(i);out.append(sector(i));i=fat[i]
  return b''.join(out)
 directory=chain(u(48))
 for p in range(0,len(directory),128):
  d=directory[p:p+128]; n=st.unpack_from('<H',d,64)[0];name=d[:max(0,n-2)].decode('utf-16le')
  if name in ('Workbook','Book'):
   start,size=st.unpack_from('<IQ',d,116);assert size>=u(56);return chain(start)[:size]
 raise ValueError('Workbook stream missing')
def records(data,start=0):
 while start+4<=len(data):
  typ,n=st.unpack_from('<HH',data,start);p=start;start+=4+n
  if start>len(data):raise ValueError('bad record length')
  yield p,typ,data[p+4:start]
  if typ==10:break

def sheets(data):
 for _,typ,d in records(data):
  if typ==0x85:
   off=st.unpack_from('<I',d)[0]; n,flag=d[6:8];name=d[8:8+n*(2 if flag&1 else 1)].decode('utf-16le' if flag&1 else 'latin1');yield name,off

def rk(x):
 if x&2: v=st.unpack('<i',st.pack('<I',x))[0]>>2
 else:v=st.unpack('<d',st.pack('<II',0,x&0xfffffffc))[0]
 return v/100 if x&1 else v

def numeric_cells(data,off):
 cells={}
 for _,typ,d in records(data,off):
  if typ in (0x203,0x27e,0x6,0xfd,0x205):
   r,c,_=st.unpack_from('<HHH',d);key=(r+1,c+1)
   if typ==0x203:cells[key]={'v':st.unpack_from('<d',d,6)[0],'kind':'number'}
   elif typ==0x27e:cells[key]={'v':rk(st.unpack_from('<I',d,6)[0]),'kind':'number'}
   elif typ==0x6:
    if d[12:14]==b'\xff\xff':cells[key]={'v':None,'kind':'formula_non_numeric','tokens':d[22:].hex()}
    else:cells[key]={'v':st.unpack_from('<d',d,6)[0],'kind':'formula','tokens':d[22:].hex()}
   elif typ==0xfd:cells[key]={'v':st.unpack_from('<I',d,6)[0],'kind':'sst'}
   else:cells[key]={'v':d[6],'kind':'error' if d[7] else 'boolean'}
  elif typ==0xbd:
   r,c=st.unpack_from('<HH',d);end=st.unpack_from('<H',d,len(d)-2)[0]
   for col in range(c,end+1):cells[(r+1,col+1)]={'v':rk(st.unpack_from('<I',d,4+6*(col-c)+2)[0]),'kind':'number'}
 return cells
