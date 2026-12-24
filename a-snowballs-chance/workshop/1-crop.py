from PIL import Image
Image.MAX_IMAGE_PIXELS=None
im=Image.open('src/garden.jpg'); im.draft('RGB',(15000,8539)); im.load(); print(im.size)
h=im.crop((11488,130,14906,8442)); h.save('src/hell2.png'); print(h.size)
h.resize((h.width//2,h.height//2),Image.LANCZOS).save('src/hell4.png')
