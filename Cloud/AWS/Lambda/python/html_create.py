from pathlib import Path
p=Path('/mnt/data/aws_lambda_visual_guide.html')
print("exists",p.exists(), "size", p.stat().st_size if p.exists() else None)
for f in ['/mnt/data/image(1).webp','/mnt/data/image(2).webp']:
    q=Path(f)
    print(f, q.exists(), q.stat().st_size if q.exists() else None)
html=p.read_text(errors='replace')
print(html[:3000])
print("\n---TAIL---\n",html[-1800:])
import base64, mimetypes, html as htmlmod
imgs=[]
for f,alt in [('/mnt/data/image(1).webp','Screenshot showing Streamlit image upload encoded as a Base64 JSON string and Lambda extracting image_base64'),('/mnt/data/image(2).webp','Screenshot showing PNG and JPEG file signature byte constants')]:
    b64=base64.b64encode(Path(f).read_bytes()).decode()
    imgs.append((f,data_uri:=f"data:image/webp;base64,{b64}",alt))
len(imgs[0][1]), len(imgs[1][1])
