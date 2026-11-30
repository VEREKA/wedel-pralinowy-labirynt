# 15 kolumn x 19 wierszy, polowka = 8 znakow (kolumny 0..7, srodek = 7)
H=19; W=15; TUN=9
MID=["####....","####.##-","   ..#GG","####.###","####...."]   # wiersze 7..11
L={}
L[1]=(["########","#......#","#o##.#.#","#.......","#.##.#.#","#....#.#","####.#.#"],
      ["####.#.#","#.......","#.##.###","#o.#...P","##.#.#.#","##...#..","########"])
L[2]=(["########","#...#...","#o#.#.#.","#.......","#.##.#.#","#....#.#","####.#.#"],
      ["####.#.#","#.......","#.#.##.#","#o#....P","#.#.##.#","#.......","########"])
L[3]=(["########","#...#...","#o#.#.#.","#.......","#.##.#.#","#....#.#","####.#.#"],
      ["####.#.#","#.......","#.#.#.##","#o#....P","#.#.##.#","#.......","########"])
L[4]=(["########","#...#...","#.#.#.#.","#o.......","#.##.##.#","#....##.#","####.#.#"][:0] or ["########","#...#...","#.#.#.#.","#o......","#.#.##.#","#....#.#","####.#.#"],
      ["####.#.#","#....#..","#.##.#.#","#o.#...P","##.#.###","##......","########"])
L[5]=(["########","#....#..","#o##.#.#","#.......","#.##.#.#","#....#.#","####.#.#"],
      ["####.#.#","#.......","#.##.#.#","#o##.#.P","#.#....#","#...##..","########"])
COLS=W
def build(n):
    top,bot=L[n]; rows=top+MID+bot
    assert len(rows)==H,(n,len(rows))
    out=[]
    for r in rows:
        assert len(r)==8,(n,r)
        out.append(r+r[:7][::-1])
    return out
def check(n):
    g=build(n); errs=[]
    P=lambda r,c: g[r][c%W] not in '#G-'
    cells=[(r,c) for r in range(H) for c in range(W) if g[r][c] in '.oP ']
    for r,c in cells:
        nb=sum(1 for dr,dc in((1,0),(-1,0),(0,1),(0,-1)) if 0<=r+dr<H and (0<=c+dc<W or r==TUN) and P(r+dr,c+dc))
        if nb<2: errs.append(('dead',r,c))
    for r in range(H-1):
        for c in range(W-1):
            if all(P(r+a,c+b) for a in(0,1) for b in(0,1)) and r not in (TUN-1,TUN): errs.append(('2x2',r,c))
    s=cells[0]; seen={s}; st=[s]
    while st:
        r,c=st.pop()
        for dr,dc in((1,0),(-1,0),(0,1),(0,-1)):
            rr,cc=r+dr,(c+dc)%W
            if 0<=rr<H and P(rr,cc) and (rr,cc) not in seen: seen.add((rr,cc)); st.append((rr,cc))
    miss=[x for x in cells if x not in seen]
    if miss: errs.append(('unreach',miss[:5]))
    return g,errs
if __name__=='__main__':
    for n in L:
        g,e=check(n)
        print('L',n,'dots',sum(r.count('.') for r in g),e)
        print('\n'.join('%2d %s'%(i,r) for i,r in enumerate(g)))
