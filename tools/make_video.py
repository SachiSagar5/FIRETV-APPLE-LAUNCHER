import os, subprocess
ROOT=os.path.expanduser("~/workspace/fire-tv-apple-launcher")
F=os.path.join(ROOT,"docs/demo-frames")
A=os.path.join(ROOT,"app/src/main/assets/featured")
segs=[("01-title.png",4),("02-home.png",4.5),("HERO",6),("04-grid.png",4.5),
("05-menu.png",4),("06-control.png",4.5),("07-search.png",4),("08-settings.png",4.5),
("09-remote.png",4),("10-profiles.png",4),("11-sources.png",4),("12-screensaver.png",4.5),
("13-player.png",4.5),("14-end.png",4)]
inputs=[]; filters=[]
for i,(name,dur) in enumerate(segs):
    if name=="HERO":
        inputs += ["-ss","2","-t",str(dur),"-i",os.path.join(A,"sintel.mp4"),
                   "-loop","1","-t",str(dur),"-i",os.path.join(F,"home-overlay.png")]
        # indices: clip=hero_i, overlay=hero_i+1 ; track separately below
    else:
        inputs += ["-loop","1","-t",str(dur),"-i",os.path.join(F,name)]
# rebuild with explicit index tracking
inputs=[]; idx=0; labels=[]
for i,(name,dur) in enumerate(segs):
    if name=="HERO":
        inputs += ["-ss","2","-t",str(dur),"-i",os.path.join(A,"sintel.mp4")]
        clip=idx; idx+=1
        inputs += ["-loop","1","-t",str(dur),"-i",os.path.join(F,"home-overlay.png")]
        ov=idx; idx+=1
        filters.append(f"[{clip}:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p[bg{i}]")
        filters.append(f"[bg{i}][{ov}:v]overlay=0:0,drawtext=fontfile=/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf:text='Hero video playing':fontsize=26:fontcolor=white:borderw=2:bordercolor=black@0.6:x=(w-text_w)/2:y=h-52[v{i}]")
    else:
        inputs += ["-loop","1","-t",str(dur),"-i",os.path.join(F,name)]
        filters.append(f"[{idx}:v]scale=1920:1080,fps=30,format=yuv420p[v{i}]")
        idx+=1
    labels.append(f"v{i}")
# xfade chain
prev=labels[0]; offset=segs[0][1]-0.6; total=segs[0][1]
for i in range(1,len(segs)):
    out=f"x{i}"
    filters.append(f"[{prev}][{labels[i]}]xfade=transition=fade:duration=0.6:offset={offset:.2f}[{out}]")
    prev=out; total+=segs[i][1]-0.6; offset=total-0.6
print("duration approx",total)
audio_idx=idx
inputs += ["-f","lavfi","-t",str(total),"-i","sine=frequency=220:sample_rate=44100",
           "-f","lavfi","-t",str(total),"-i","sine=frequency=330:sample_rate=44100",
           "-f","lavfi","-t",str(total),"-i","sine=frequency=440:sample_rate=44100"]
filters.append(f"[{audio_idx}:a][{audio_idx+1}:a][{audio_idx+2}:a]amix=inputs=3,volume=0.05,afade=t=in:d=2,afade=t=out:st={total-3:.2f}:d=3[aout]")
out=os.path.expanduser("~/workspace/your_files/TV-Launcher-Demo.mp4")
cmd=["ffmpeg","-y",*inputs,"-filter_complex",";".join(filters),
     "-map",f"[{prev}]","-map","[aout]","-c:v","libx264","-preset","veryfast","-crf","21",
     "-pix_fmt","yuv420p","-r","30","-c:a","aac","-b:a","96k","-movflags","+faststart",out]
r=subprocess.run(cmd,capture_output=True,text=True)
print(r.stderr[-3000:])
print("rc",r.returncode, out, os.path.getsize(out) if os.path.exists(out) else None)
