/** Foreground half-duplex session: only a current, successfully completed utterance may reopen the mic. */
export class ContinuousVoice {
  private generation=0;
  private request="";
  private phase:"off"|"listen"|"think"|"speak"="off";
  get active(){return this.phase!=="off";}
  get current(){return this.generation;}
  start(){this.stop();this.phase="listen";return this.generation;}
  stop(){this.generation++;this.phase="off";this.request="";}
  valid(token:number){return this.active&&token===this.generation;}
  listen(token:number,id:string){if(!this.valid(token))return false;this.request=id;this.phase="listen";return true;}
  speak(token:number,id:string){if(!this.valid(token)||this.phase!=="think")return false;this.request=id;this.phase="speak";return true;}
  event(id:string|undefined,state:string|undefined,text?:string,completed=false):"ignore"|"stop"|"answer"|"listen" {
    if(!this.active||!id||id!==this.request)return "ignore";
    if(state==="error"){this.stop();return "stop";}
    if(state!=="idle")return "ignore";
    this.request="";
    if(this.phase==="listen"&&text?.trim()){this.phase="think";return "answer";}
    // Native cancellation/focus loss also emits idle; only natural playback completion advances.
    if(this.phase==="speak"&&completed){this.phase="listen";return "listen";}
    this.stop();return "stop";
  }
}
