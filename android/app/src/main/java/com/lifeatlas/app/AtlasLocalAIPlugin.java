package com.lifeatlas.app;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.JSArray;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Foreground, explicitly requested voice only. No network recognizer fallback or model download.
 */
@CapacitorPlugin(
    name = "AtlasLocalAI",
    permissions = {
      @Permission(
          alias = "microphone",
          strings = {Manifest.permission.RECORD_AUDIO})
    })
public class AtlasLocalAIPlugin extends Plugin {
  private SpeechRecognizer recognizer;
  private TextToSpeech tts;
  private AtlasNeuralVoice neural;
  private boolean ttsReady;
  private AudioManager audio;
  private AudioFocusRequest focus;
  private boolean hasFocus;
  private com.lifeatlas.app.wakeword.voice.AtlasAudioOwnershipCoordinator.Owner atlasOwner;

  private boolean acquireOwnership(
      com.lifeatlas.app.wakeword.voice.AtlasAudioOwnershipCoordinator.Owner wanted) {
    var audio = com.lifeatlas.app.wakeword.voice.AtlasAudioOwnershipCoordinator.INSTANCE;
    if (audio.getCurrentOwner()
        != com.lifeatlas.app.wakeword.voice.AtlasAudioOwnershipCoordinator.Owner.NONE) return false;
    if (!audio.tryAcquire(wanted)) return false;
    atlasOwner = wanted;
    return true;
  }

  private void releaseOwnership() {
    if (atlasOwner != null) {
      com.lifeatlas.app.wakeword.voice.AtlasAudioOwnershipCoordinator.INSTANCE.release(atlasOwner);
      atlasOwner = null;
    }
  }

  private volatile String activeUtterance;
  private String voiceRequestId = "";
  private int voiceEpoch;
  private int pendingPermissionEpoch = -1;
  private final AudioManager.OnAudioFocusChangeListener focusListener =
      change -> {
        if (change < 0) getActivity().runOnUiThread(() -> stopInternal());
      };
  private final BroadcastReceiver noisy =
      new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
          stopInternal();
        }
      };

  @Override
  public void load() {
    neural = new AtlasNeuralVoice(getContext());
    audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
    ContextCompat.registerReceiver(
        getContext(),
        noisy,
        new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),
        ContextCompat.RECEIVER_NOT_EXPORTED);
    getActivity()
        .runOnUiThread(
            () -> {
              tts =
                  new TextToSpeech(
                      getContext(),
                      status -> {
                        ttsReady = status == TextToSpeech.SUCCESS;
                      });
              tts.setOnUtteranceProgressListener(
                  new UtteranceProgressListener() {
                    @Override
                    public void onStart(String id) {
                      getActivity().runOnUiThread(() -> {
                        if (id.equals(activeUtterance)) emit("speaking", null, null);
                      });
                    }

                    @Override
                    public void onDone(String id) {
                      getActivity()
                          .runOnUiThread(
                              () -> {
                                if (id.equals(activeUtterance)) {
                                  activeUtterance = null;
                                  releaseFocus();
                                  emit("idle", null, null, true);
                                }
                              });
                    }

                    @Override
                    public void onError(String id) {
                      getActivity()
                          .runOnUiThread(
                              () -> {
                                if (id.equals(activeUtterance)) {
                                  activeUtterance = null;
                                  releaseFocus();
                                  emit("error", null, "Offline speech playback failed.");
                                }
                              });
                    }
                  });
            });
  }

  private boolean recognitionAvailable() {
    return Build.VERSION.SDK_INT >= 31
        && SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext());
  }

  private List<Voice> installedVoices() {
    List<Voice> result = new ArrayList<>();
    if (!ttsReady || tts == null) return result;
    // Upstream Sherpa system TTS logs synthesized text; use only the optional in-process adapter.
    if ("com.k2fsa.sherpa.onnx.tts.engine".equals(tts.getDefaultEngine())) return result;
    Set<Voice> voices = tts.getVoices();
    if (voices == null) return result;
    for (Voice voice : voices)
      if (!voice.isNetworkConnectionRequired()
          && !voice.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) result.add(voice);
    Locale locale = Locale.getDefault();
    result.sort(Comparator.<Voice>comparingInt(v ->
        v.getLocale().equals(locale) ? 0 : v.getLocale().getLanguage().equals(locale.getLanguage()) ? 1 : "en".equals(v.getLocale().getLanguage()) ? 2 : 3)
        // Favor response latency within the matching locale; quality breaks ties.
        .thenComparingInt(Voice::getLatency)
        .thenComparing(Comparator.comparingInt(Voice::getQuality).reversed()).thenComparing(Voice::getName));
    return result;
  }

  private Voice offlineVoice() { return offlineVoice(""); }

  private Voice offlineVoice(String preferred) {
    List<Voice> options = installedVoices();
    if (!preferred.isEmpty())
      for (Voice voice : options) if (preferred.equals(voice.getName())) return voice;
    String language = Locale.getDefault().getLanguage();
    for (Voice voice : options) if (language.equals(voice.getLocale().getLanguage())) return voice;
    for (Voice voice : options) if ("en".equals(voice.getLocale().getLanguage())) return voice;
    return options.isEmpty() ? null : options.get(0);
  }

  @PluginMethod
  public void offlineVoices(PluginCall call) {
    getActivity().runOnUiThread(() -> {
      JSArray voices = new JSArray();
      if(neural!=null && neural.available()){
        // Official Kokoro English v0.19 speaker table; the pack verifier requires this model.
        String[] names={"American · AF","Bella","Nicole","Sarah","Sky","Adam","Michael","Emma","Isabella","George","Lewis"};
        for(int i=0;i<names.length;i++)voices.put(new JSObject().put("id","neural:"+i).put("name",names[i]+" · Kokoro").put("locale",i<7?"en-US":"en-GB").put("quality",500));
      }
      for (Voice voice : installedVoices()) {
        if (voices.length() >= 60) break;
        voices.put(new JSObject().put("id", voice.getName())
            .put("locale", voice.getLocale().toLanguageTag()).put("quality", voice.getQuality()));
      }
      call.resolve(new JSObject().put("voices", voices));
    });
  }

  private void emit(String state, String text, String error) {
    emit(state, text, error, false);
  }

  private void emit(String state, String text, String error, boolean completed) {
    JSObject result = new JSObject().put("requestId", voiceRequestId).put("state", state).put("completed", completed);
    if (text != null) result.put("text", text);
    if (error != null) result.put("error", error);
    notifyListeners("voice", result);
  }

  private boolean acquireFocus() {
    if (audio == null) return false;
    int result;
    if (Build.VERSION.SDK_INT >= 26) {
      focus =
          new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_EXCLUSIVE)
              .setAudioAttributes(
                  new AudioAttributes.Builder()
                      .setUsage(AudioAttributes.USAGE_ASSISTANT)
                      .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                      .build())
              .setOnAudioFocusChangeListener(focusListener)
              .build();
      result = audio.requestAudioFocus(focus);
    } else
      result =
          audio.requestAudioFocus(
              focusListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT);
    hasFocus = result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
    return hasFocus;
  }

  private void releaseFocus() {
    releaseOwnership();
    if (!hasFocus || audio == null) return;
    hasFocus = false;
    if (Build.VERSION.SDK_INT >= 26 && focus != null) audio.abandonAudioFocusRequest(focus);
    else audio.abandonAudioFocus(focusListener);
    focus = null;
  }

  private void stopInternal() { stopInternal(true); }

  private void stopInternal(boolean notify) {
    voiceEpoch++;
    activeUtterance = null;
    if (recognizer != null) {
      recognizer.cancel();
      recognizer.destroy();
      recognizer = null;
    }
    if (tts != null) tts.stop();
    if (neural != null) neural.stop();
    releaseFocus();
    if (notify) emit("idle", null, null);
  }

  private JSObject inferenceJson(org.json.JSONObject value) {
    try {
      return JSObject.fromJSONObject(value);
    } catch (org.json.JSONException e) {
      return new JSObject();
    }
  }

  private com.lifeatlas.app.ai.AtlasInferenceRuntime inference() {
    return com.lifeatlas.app.ai.AtlasInferenceRuntime.get(getContext());
  }

  @PluginMethod
  public void deviceState(PluginCall call) {
    android.app.KeyguardManager keyguard =
        (android.app.KeyguardManager) getContext().getSystemService(Context.KEYGUARD_SERVICE);
    call.resolve(new JSObject().put("locked", keyguard == null || keyguard.isKeyguardLocked()));
  }

  @PluginMethod
  public void runtimeStatus(PluginCall call) {
    call.resolve(inferenceJson(inference().status()));
  }

  @PluginMethod
  public void setPolicy(PluginCall call) {
    try {
      inference().setPolicy(call.getObject("policy", new JSObject()));
      call.resolve();
    } catch (Exception e) {
      call.reject("Invalid runtime policy");
    }
  }

  @PluginMethod
  public void configure(PluginCall call) {
    try {
      inference().configure(call.getObject("options", new JSObject()));
      call.resolve();
    } catch (Exception e) {
      call.reject(e.getMessage());
    }
  }

  @PluginMethod
  public void loadModel(PluginCall call) {
    inference()
        .load()
        .whenComplete(
            (value, error) -> {
              if (error != null)
                call.reject("Model load failed. Check memory, template and model integrity.");
              else call.resolve(inferenceJson(value));
            });
  }

  @PluginMethod
  public void generate(PluginCall call) {
    String request = call.getString("requestId", "");
    org.json.JSONArray messages = call.getArray("messages");
    try {
      if (messages == null)
        messages =
            new org.json.JSONArray()
                .put(
                    new org.json.JSONObject()
                        .put("role", "user")
                        .put("content", call.getString("prompt", "")));
    } catch (Exception e) {
      call.reject("Invalid messages");
      return;
    }
    JSObject options = call.getObject("options", new JSObject());
    if (call.getInt("maxTokens") != null) options.put("maxTokens", call.getInt("maxTokens"));
    inference()
        .generate(
            request,
            messages,
            options,
            Boolean.TRUE.equals(call.getBoolean("structured", false)),
            token -> {
              if (inference().policy().optBoolean("streaming", true))
                notifyListeners(
                    "token", new JSObject().put("requestId", request).put("token", token));
            })
        .whenComplete(
            (value, error) -> {
              if (error != null)
                call.reject(
                    "Local generation failed or was canceled. Check the model and context budget.");
              else call.resolve(inferenceJson(value));
            });
  }

  @PluginMethod
  public void cancel(PluginCall call) {
    inference().cancel(call.getString("requestId", ""));
    call.resolve();
  }

  @PluginMethod
  public void unload(PluginCall call) {
    inference()
        .unload()
        .whenComplete(
            (v, e) -> {
              if (e != null) call.reject("Could not unload model");
              else call.resolve();
            });
  }

  @PluginMethod
  public void resetContext(PluginCall call) {
    inference()
        .reset()
        .whenComplete(
            (v, e) -> {
              if (e != null) call.reject("Could not reset context");
              else call.resolve();
            });
  }

  @PluginMethod
  public void voiceStatus(PluginCall call) {
    getActivity()
        .runOnUiThread(
            () ->
                call.resolve(
                    new JSObject()
                        .put("recognition", recognitionAvailable())
                        .put("speech", offlineVoice() != null || (neural!=null && neural.available()))
                        .put(
                            "reason",
                            "Offline recognition requires Android 12+ and an installed on-device"
                                + " recognizer. Speech requires a downloaded offline voice for the"
                                + " device language.")));
  }

  @PluginMethod
  public void listen(PluginCall call) {
    if (!recognitionAvailable()) {
      call.reject(
          "On-device speech recognition is unavailable. Online recognition will not be used.");
      return;
    }
    if (getPermissionState("microphone") != PermissionState.GRANTED) {
      if (pendingPermissionEpoch >= 0) {
        call.reject("A microphone permission request is already pending.");
        return;
      }
      pendingPermissionEpoch = voiceEpoch;
      requestPermissionForAlias("microphone", call, "microphoneResult");
      return;
    }
    startListening(call);
  }

  @PermissionCallback
  private void microphoneResult(PluginCall call) {
    int expected = pendingPermissionEpoch;
    pendingPermissionEpoch = -1;
    if (expected < 0 || expected != voiceEpoch) {
      call.reject("Voice request canceled while the app was inactive. Retry from unlocked Atlas.");
      return;
    }
    if (getPermissionState("microphone") != PermissionState.GRANTED) {
      call.reject("Microphone permission denied. Type a message instead.");
      return;
    }
    startListening(call);
  }

  private void startListening(PluginCall call) {
    getActivity()
        .runOnUiThread(
            () -> {
              if (!getActivity().hasWindowFocus()) {
                call.reject("Return to unlocked Atlas before starting the microphone.");
                return;
              }
              stopInternal();
              voiceRequestId = call.getString("requestId", "");
              if (!recognitionAvailable() || Build.VERSION.SDK_INT < 31) {
                call.reject("Offline recognition unavailable.");
                return;
              }
              if (!acquireOwnership(
                  com.lifeatlas.app.wakeword.voice.AtlasAudioOwnershipCoordinator.Owner
                      .SPEECH_RECOGNIZER)) {
                call.reject(
                    "Atlas voice is already using audio. Pause wake listening or use the existing"
                        + " voice session.");
                return;
              }
              if (!acquireFocus()) {
                releaseOwnership();
                call.reject("Audio focus unavailable. Stop other playback and retry.");
                return;
              }
              try {
                final int epoch = voiceEpoch;
                recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
                recognizer.setRecognitionListener(
                    new RecognitionListener() {
                      @Override
                      public void onReadyForSpeech(Bundle b) {
                        if (epoch != voiceEpoch) return;
                        emit("listening", null, null);
                      }

                      @Override
                      public void onBeginningOfSpeech() {
                        if (epoch != voiceEpoch) return;
                        emit("listening", null, null);
                      }

                      @Override
                      public void onRmsChanged(float rms) {}

                      @Override
                      public void onBufferReceived(byte[] b) {}

                      @Override
                      public void onEndOfSpeech() {
                        if (epoch != voiceEpoch) return;
                        emit("thinking", null, null);
                      }

                      @Override
                      public void onError(int code) {
                        if (epoch != voiceEpoch) return;
                        stopInternal(false);
                        emit(
                            "error",
                            null,
                            "Offline recognition failed ("
                                + code
                                + "). No online fallback was used.");
                      }

                      @Override
                      public void onResults(Bundle b) {
                        if (epoch != voiceEpoch) return;
                        ArrayList<String> results =
                            b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        String text = results == null || results.isEmpty() ? "" : results.get(0);
                        stopInternal(false);
                        emit("idle", text, null);
                      }

                      @Override
                      public void onPartialResults(Bundle b) {}

                      @Override
                      public void onEvent(int event, Bundle b) {}
                    });
                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(
                    RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                    RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                recognizer.startListening(intent);
                emit("listening", null, null);
                call.resolve();
              } catch (Exception error) {
                stopInternal();
                call.reject("Could not start on-device recognition.", error);
              }
            });
  }

  @PluginMethod
  public void speak(PluginCall call) {
    String text = call.getString("text", "");
    if (text.trim().isEmpty() || text.length() > 4000) {
      call.reject("Speech text must contain 1–4000 characters.");
      return;
    }
    getActivity()
        .runOnUiThread(
            () -> {
              if (!getActivity().hasWindowFocus()) {
                call.reject("Return to Atlas before starting speech.");
                return;
              }
              stopInternal();
              voiceRequestId = call.getString("requestId", "");
              String preferred=call.getString("voiceId","");
              // Auto always uses the installed offline engine. Neural speech is explicit opt-in.
              boolean neuralRequested=preferred.matches("neural:(?:[0-9]|10)");
              if(neuralRequested){
                if(neural==null||!neural.available()){call.reject("The selected neural pack is unavailable. Choose an installed offline voice.");return;}
                if(!acquireOwnership(com.lifeatlas.app.wakeword.voice.AtlasAudioOwnershipCoordinator.Owner.TTS)){call.reject("Another Atlas voice session owns audio");return;}
                if(!acquireFocus()){releaseOwnership();call.reject("Audio focus unavailable.");return;}
                final int epoch=voiceEpoch;
                float speed=1.0f;
                switch(call.getString("delivery","neutral")){
                  case "calm":speed=.88f;break;
                  case "warm":speed=.94f;break;
                  case "playful":speed=1.03f;break;
                  case "excited":speed=1.08f;break;
                }
                boolean started=neural.start(text,Integer.parseInt(preferred.substring(7)),speed,
                  ()->getActivity().runOnUiThread(()->{if(epoch==voiceEpoch){releaseFocus();emit("idle",null,null,true);}}),
                  ()->getActivity().runOnUiThread(()->{if(epoch==voiceEpoch){releaseFocus();emit("error",null,"Neural speech failed. Choose another offline voice.");}}));
                if(!started){releaseFocus();call.reject("Neural speech is busy or unavailable.");return;}
                emit("speaking",null,null);call.resolve();return;
              }
              Voice voice = offlineVoice(preferred);
              if (voice == null) {
                call.reject(
                    "No offline voice is installed for the device language. Online speech is"
                        + " disabled.");
                return;
              }
              if (!acquireOwnership(
                  com.lifeatlas.app.wakeword.voice.AtlasAudioOwnershipCoordinator.Owner.TTS)) {
                call.reject("Another Atlas voice session owns audio");
                return;
              }
              if (!acquireFocus()) {
                releaseOwnership();
                call.reject("Audio focus unavailable.");
                return;
              }
              if (tts.setVoice(voice) == TextToSpeech.ERROR) {
                releaseFocus();
                call.reject("Offline voice unavailable.");
                return;
              }
              // Bounded, engine-independent prosody hints; never choose a network voice.
              float pitch = 1.0f, rate = 1.0f;
              switch (call.getString("delivery", "neutral")) {
                case "warm": pitch = 1.06f; rate = 0.94f; break;
                case "calm": pitch = 0.98f; rate = 0.88f; break;
                case "playful": pitch = 1.09f; rate = 1.03f; break;
                case "excited": pitch = 1.12f; rate = 1.08f; break;
                default: break;
              }
              // Reset both properties per utterance, including neutral.
              tts.setPitch(pitch);
              tts.setSpeechRate(rate);
              activeUtterance = java.util.UUID.randomUUID().toString();
              if (tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, activeUtterance)
                  == TextToSpeech.ERROR) {
                stopInternal();
                call.reject("Offline speech failed.");
              } else call.resolve();
            });
  }

  @PluginMethod
  public void stopVoice(PluginCall call) {
    getActivity()
        .runOnUiThread(
            () -> {
              stopInternal();
              call.resolve();
            });
  }

  @Override
  protected void handleOnPause() {
    getActivity().runOnUiThread(()->{stopInternal();if(neural!=null)neural.release();});
  }

  @Override
  protected void handleOnDestroy() {
    getContext().unregisterReceiver(noisy);
    getActivity()
        .runOnUiThread(
            () -> {
              stopInternal();
              if(neural!=null)neural.close();
              if (tts != null) {
                tts.shutdown();
                tts = null;
              }
            });
  }
}
