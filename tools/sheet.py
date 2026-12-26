"""Contact sheet: python3 tools/sheet.py out.jpg cols width a.jpg b.jpg ..."""
import sys, cv2, numpy as np
out, cols, w = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); I = []
for p in sys.argv[4:]: im = cv2.imread(p); I.append(cv2.resize(im, (w, w * im.shape[0] // im.shape[1]), interpolation=cv2.INTER_AREA))
while len(I) % cols: I.append(np.zeros_like(I[0]))
cv2.imwrite(out, np.vstack([np.hstack(I[i:i + cols]) for i in range(0, len(I), cols)]), [1, 88])
