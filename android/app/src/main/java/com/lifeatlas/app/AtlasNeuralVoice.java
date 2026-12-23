package com.lifeatlas.app;

import android.content.Context;
import android.content.res.AssetManager;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.concurrent.ScheduledThreadPoolExecutor;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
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
  private final ScheduledThreadPoolExecutor worker=new ScheduledThreadPoolExecutor(1);
  private Object cachedEngine; // worker thread only
  private ScheduledFuture<?> eviction;
  private volatile boolean closed;
  private volatile Boolean packAvailable;
  private final AtomicLong epoch=new AtomicLong();
  private volatile AudioTrack track;
  private volatile boolean busy;
  AtlasNeuralVoice(Context context){this.context=context.getApplicationContext();worker.setRemoveOnCancelPolicy(true);worker.setExecuteExistingDelayedTasksAfterShutdownPolicy(false);}
  boolean available() {
    if(android.os.Build.VERSION.SDK_INT<23||closed)return false;
    if(packAvailable!=null)return packAvailable;
    try {
      Class.forName(PREFIX+"OfflineTts",false,getClass().getClassLoader());
      for(String name:new String[]{"model.onnx","voices.bin","tokens.txt","espeak-ng-data.zip"})
        try(java.io.InputStream in=context.getAssets().open(BASE+name)){if(in.read()==-1)return false;}
      packAvailable=true;return true;
    }catch(Exception | LinkageError e){packAvailable=false;return false;}
  }
  private static Object config(String name)throws Exception{return Class.forName(PREFIX+name).getConstructor().newInstance();}
  private static void set(Object obj,String method,Class<?> type,Object value)throws Exception{obj.getClass().getMethod(method,type).invoke(obj,value);}
  // Only public phonemizer dictionaries are copied. Never write text or PCM.
  // v1.13.8 expects a real filesystem directory for its eSpeak frontend.
  private File phonemeData() throws Exception {
    synchronized(AtlasNeuralVoice.class){
      File root=new File(context.getNoBackupFilesDir(),"atlas-kokoro-int8-v019-phonemes");
      if(new File(root,"phondata").isFile())return root;
      File temp=new File(context.getNoBackupFilesDir(),"atlas-kokoro-phonemes-stage-"+UUID.randomUUID());
      if(!temp.mkdir())throw new IllegalStateException("Could not prepare phonemizer");
      try(InputStream stream=context.getAssets().open(BASE+"espeak-ng-data.zip");ZipInputStream zip=new ZipInputStream(stream)){
        String prefix=temp.getCanonicalPath()+File.separator;int count=0;long bytes=0;byte[] buffer=new byte[32768];
        for(ZipEntry entry;(entry=zip.getNextEntry())!=null;){
          if(++count>1000||entry.isDirectory())throw new IllegalStateException("Invalid phonemizer archive");
          File file=new File(temp,entry.getName());
          if(!file.getCanonicalPath().startsWith(prefix)||file.exists())throw new IllegalStateException("Invalid phonemizer path");
          File parent=file.getParentFile();
          if(!parent.isDirectory()&&!parent.mkdirs())throw new IllegalStateException("Could not prepare phonemizer directory");
          try(FileOutputStream out=new FileOutputStream(file)){for(int n;(n=zip.read(buffer))!=-1;){bytes+=n;if(bytes>32L*1024*1024)throw new IllegalStateException("Phonemizer data too large");out.write(buffer,0,n);}}
          zip.closeEntry();
        }
        if(!new File(temp,"phondata").isFile()||!temp.renameTo(root))throw new IllegalStateException("Could not install phonemizer");
        return root;
      }finally{deleteStage(temp);}
    }
  }
  private static void deleteStage(File file){File[] children=file.listFiles();if(children!=null)for(File child:children)deleteStage(child);file.delete();}
  private void freeEngine(){
    Object engine=cachedEngine;cachedEngine=null;
    if(engine!=null)try{engine.getClass().getMethod("free").invoke(engine);}catch(Exception|LinkageError ignored){}
  }
  private Object engine()throws Exception{
    Object k=config("OfflineTtsKokoroModelConfig");
    set(k,"setModel",String.class,BASE+"model.onnx");
    set(k,"setVoices",String.class,BASE+"voices.bin");
    set(k,"setTokens",String.class,BASE+"tokens.txt");
    set(k,"setDataDir",String.class,phonemeData().getAbsolutePath());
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
    if(!available()||busy||closed)return false;
    if(eviction!=null){eviction.cancel(false);eviction=null;}
    final long id=epoch.incrementAndGet();busy=true;
    worker.execute(()->{
      Object engine=null;boolean success=false;
      try{
        if(id!=epoch.get())return;
        if(cachedEngine==null)cachedEngine=engine();
        engine=cachedEngine;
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
      }catch(Exception | LinkageError e){freeEngine(); /* No synthesis text or exception payload in logs. */ }
      finally{
        synchronized(this){
          busy=false;
          if(!closed)eviction=worker.schedule(this::freeEngine,30,TimeUnit.SECONDS);
        }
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
  synchronized void release(){stop();if(eviction!=null){eviction.cancel(false);eviction=null;}if(!closed)worker.execute(this::freeEngine);}
  synchronized void close(){if(closed)return;release();closed=true;worker.shutdown();}
}
