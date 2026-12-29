"""Read back a repaired week-three proof and student PDF at printer resolutions."""
import sys
from pathlib import Path
import pymupdf
import numpy as np


def inspect(path, proof):
    with pymupdf.open(path) as doc:
        assert len(doc) == 1
        p = doc[0]
        assert abs(p.rect.width-595) < 2 and abs(p.rect.height-842) < 2
        body = p.get_text()
        assert ('NOT FOR DISTRIBUTION' in body) == proof
        assert 'Possible answers' not in body and 'AnswerTwin teacher report' not in body
        chart, = [item for item in p.get_image_info() if (item['width'], item['height']) == (960,640)]
        box = pymupdf.Rect(chart['bbox'])
        assert p.rect.contains(box)
        for dpi in (150, 300, 600):
            pix = p.get_pixmap(dpi=dpi, clip=box, colorspace=pymupdf.csGRAY)
            page = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width)
            for grey in (120, 160, 200):
                def fill(x, y):
                    # A 20px window excludes other points, even on adjacent values.
                    cx = round((box.x0 + (x+.5)*box.width/960)*dpi/72-pix.x)
                    cy = round((box.y0 + (y+.5)*box.height/640)*dpi/72-pix.y)
                    r = round(10*box.width/960*dpi/72)
                    patch = page[cy-r:cy+r, cx-r:cx+r] < grey
                    yy,xx = np.where(patch)
                    assert len(xx), (path, dpi, grey, x, y)
                    return len(xx) / ((np.ptp(xx)+1)*(np.ptp(yy)+1))

                shapes = [[fill(112,48)], [fill(528,48)]]
                for i,pair in enumerate([(2,7),(3,8),(4,9),(5,6)]):
                    for j,value in enumerate(pair):
                        shapes[j].append(fill(200+208*i,552-22*value))
                square,circle = min(shapes[0]),max(shapes[1])
                print(path.name,dpi,grey,round(square,3),round(circle,3))
                assert square > .9 and circle < .86 and square-circle > .1


if __name__ == '__main__':
    proof, student = map(Path, sys.argv[1:])
    inspect(proof, True)
    inspect(student, False)
