package com.lifeatlas.app;

import android.content.Context;
import android.content.res.AssetManager;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Optional in-process Sherpa/Kokoro voice. No service intent, network, audio file or transcript logging.
 * A verified release AAR and matching assets are supplied during build, never downloaded during speech.
 * Reflective binding keeps the ordinary app build independent of the optional native dependency.
 */
final class AtlasNeuralVoice {
  private static final String PREFIX="com.k2fsa.sherpa.onnx.";
  private static final String BASE="atlas-neural-voice/";
  private final Context context;
  private final ExecutorService worker=Executors.newSingleThreadExecutor();
  private final AtomicLong epoch=new AtomicLong();
  private volatile AudioTrack track;
  private volatile boolean busy;
  AtlasNeuralVoice(Context context){this.context=context.getApplicationContext();}
  boolean available() {
    if(android.os.Build.VERSION.SDK_INT<23)return false;
    try {
      Class.forName(PREFIX+"OfflineTts",false,getClass().getClassLoader());
      for(String name:new String[]{"model.onnx","voices.bin","tokens.txt","lexicon.txt"})
        try(java.io.InputStream in=context.getAssets().open(BASE+name)){if(in.read()==-1)return false;}
      return true;
    }catch(Exception | LinkageError e){return false;}
  }
  private static Object config(String name)throws Exception{return Class.forName(PREFIX+name).getConstructor().newInstance();}
  private static void set(Object obj,String method,Class<?> type,Object value)throws Exception{obj.getClass().getMethod(method,type).invoke(obj,value);}
  private Object engine()throws Exception{
    Object k=config("OfflineTtsKokoroModelConfig");
    set(k,"setModel",String.class,BASE+"model.onnx");
    set(k,"setVoices",String.class,BASE+"voices.bin");
    set(k,"setTokens",String.class,BASE+"tokens.txt");
    set(k,"setLexicon",String.class,BASE+"lexicon.txt");
    Object model=config("OfflineTtsModelConfig");
    set(model,"setKokoro",k.getClass(),k);
    set(model,"setNumThreads",int.class,2);
    set(model,"setDebug",boolean.class,false);
    set(model,"setProvider",String.class,"cpu");
    Object conf=config("OfflineTtsConfig");
    set(conf,"setModel",model.getClass(),model);
    set(conf,"setMaxNumSentences",int.class,1);
    return Class.forName(PREFIX+"OfflineTts").getConstructor(AssetManager.class,conf.getClass()).newInstance(context.getAssets(),conf);
  }
  // Sentence-sized chunks bound generated PCM and reduce time to the first playable phrase.
  static String[] phrases(String text){return text.trim().split("(?<=[.!?])\\s+");}
  synchronized boolean start(String text,int speaker,float speed,Runnable done,Runnable error){
    if(!available()||busy)return false;
    final long id=epoch.incrementAndGet();busy=true;
    worker.execute(()->{
      Object engine=null;boolean success=false;
      try{
        engine=engine();
        int speakers=(Integer)engine.getClass().getMethod("numSpeakers").invoke(engine);
        if(speaker<0||speaker>=speakers)throw new IllegalArgumentException("Voice unavailable");
        for(String phrase:phrases(text)){
          if(id!=epoch.get())return;
          // Split exceptionally long tokens/phrases without allocating unbounded audio.
          for(int start=0;start<phrase.length()&&id==epoch.get();){
            int end=Math.min(start+280,phrase.length());
            if(end<phrase.length()){int space=phrase.lastIndexOf(' ',end);if(space>start)end=space;}
            String piece=phrase.substring(start,end).trim();start=end;
            if(piece.isEmpty())continue;
            Object audio=engine.getClass().getMethod("generate",String.class,int.class,float.class).invoke(engine,piece,speaker,speed);
            if(id!=epoch.get())return;
            float[] samples=(float[])audio.getClass().getMethod("getSamples").invoke(audio);
            int rate=(Integer)audio.getClass().getMethod("getSampleRate").invoke(audio);
            if(samples.length==0||rate<8000||rate>48000||samples.length>rate*90)throw new IllegalStateException("Invalid audio");
            play(id,samples,rate);
          }
        }
        success=id==epoch.get();
      }catch(Exception | LinkageError e){ /* No synthesis text or exception payload in logs. */ }
      finally{
        if(engine!=null)try{engine.getClass().getMethod("free").invoke(engine);}catch(Exception ignored){}
        busy=false;
        if(id==epoch.get()){if(success)done.run();else error.run();}
      }
    });return true;
  }
  private void play(long id,float[] samples,int sampleRate)throws Exception{
    short[] pcm=new short[samples.length];
    for(int i=0;i<pcm.length;i++)pcm[i]=(short)(32767*Math.max(-1,Math.min(1,samples[i])));
    AudioTrack local=new AudioTrack.Builder()
      .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANT).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
      .setAudioFormat(new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(sampleRate).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
      .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(pcm.length*2).build();
    try{
      synchronized(this){if(id!=epoch.get())return;track=local;}
      if(local.write(pcm,0,pcm.length)!=pcm.length)throw new IllegalStateException("Audio write failed");
      synchronized(this){if(id!=epoch.get())return;local.play();}
      long deadline=android.os.SystemClock.elapsedRealtime()+10000+1000L*pcm.length/sampleRate;
      while(id==epoch.get()&&local.getPlaybackHeadPosition()<pcm.length){
        if(android.os.SystemClock.elapsedRealtime()>deadline)throw new IllegalStateException("Audio timeout");
        Thread.sleep(25);
      }
    }finally{synchronized(this){if(track==local)track=null;}local.release();}
  }
  synchronized void stop(){epoch.incrementAndGet();AudioTrack local=track;if(local!=null)try{local.pause();}catch(IllegalStateException ignored){}}
  void close(){stop();worker.shutdown();}
}
