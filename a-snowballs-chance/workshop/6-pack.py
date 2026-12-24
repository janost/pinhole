from PIL import Image
import json,os,sys
d=sys.argv[1]; os.makedirs(d,exist_ok=True)
Image.open('cast.png').save(d+'/cast.webp',quality=86,alpha_quality=90,method=6,exact=True)
Image.open('cap.png').resize((1024,Image.open('cap.png').height//2),Image.LANCZOS).save(d+'/caps.webp',quality=70,method=6)
Image.open('board.png').save(d+'/board.webp',quality=84,method=6)
Image.open('flat.png').save(d+'/flat.webp',quality=82,method=6)
Image.open('winter.png').save(d+'/winter.webp',quality=82,method=6)
json.dump(json.load(open('cast_out.json')),open(d+'/cast.json','w'),separators=(',',':'))
for f in os.listdir(d): print(f,os.path.getsize(d+'/'+f))
