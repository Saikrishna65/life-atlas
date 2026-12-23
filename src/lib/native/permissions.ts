import {registerPlugin} from '@capacitor/core';
export interface AudioPermission {supported:boolean;granted:boolean;state:string;}
type PinResult={supported:boolean;requested:boolean;updated?:boolean};
export const atlasPermissions=registerPlugin<{
 getAudioPermission():Promise<AudioPermission>;
 requestAudioPermission():Promise<AudioPermission>;
 openAppSettings():Promise<unknown>;
 requestLocationPermission():Promise<{granted:boolean}>;
 pinModuleShortcut(options:{module:string}):Promise<PinResult>;
 pinGalleryShortcut():Promise<PinResult>;
}>('AtlasPermissions');
