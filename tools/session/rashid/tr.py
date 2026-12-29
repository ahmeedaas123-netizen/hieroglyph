# python3 tr.py media_file out.txt : Arabic speech to text with timestamps
import sys,subprocess,numpy as np,sherpa_onnx as s,time
M='/home/claude/asr/sherpa-onnx-whisper-turbo/turbo-'
raw=subprocess.run(['ffmpeg','-v','error','-i',sys.argv[1],'-ac','1','-ar','16000','-f','f32le','-'],stdout=subprocess.PIPE,check=True).stdout
a=np.frombuffer(raw,np.float32)
r=s.OfflineRecognizer.from_whisper(encoder=M+'encoder.int8.onnx',decoder=M+'decoder.int8.onnx',tokens=M+'tokens.txt',language='ar',task='transcribe',num_threads=2)
c=s.VadModelConfig();c.silero_vad.model='/home/claude/asr/silero_vad.onnx';c.silero_vad.min_silence_duration=0.4;c.silero_vad.max_speech_duration=25;c.sample_rate=16000
v=s.VoiceActivityDetector(c,buffer_size_in_seconds=120)
t=time.time();f=open(sys.argv[2],'w')
def drain():
    while not v.empty():
        g=v.front;st=r.create_stream();st.accept_waveform(16000,np.array(g.samples,np.float32));r.decode_stream(st)
        m=int(g.start/16000);f.write(f'{m//60}:{m%60:02d} {st.result.text.strip()}\n');f.flush();v.pop()
for i in range(0,len(a),512): v.accept_waveform(a[i:i+512]);drain()
v.flush();drain();print('audio',len(a)/16000,'took',round(time.time()-t,1))
