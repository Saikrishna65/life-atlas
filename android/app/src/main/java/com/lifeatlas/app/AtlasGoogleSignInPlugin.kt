package com.lifeatlas.app

import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.*

/** Explicit user-initiated Android credential sheet, no embedded browser or token persistence. */
@CapacitorPlugin(name = "AtlasGoogleSignIn")
class AtlasGoogleSignInPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var active = false

    @PluginMethod
    fun signIn(call: PluginCall) {
        val clientId = call.getString("clientId") ?: ""
        val nonce = call.getString("nonce") ?: ""
        if (!clientId.matches(Regex("[A-Za-z0-9_-]+\\.apps\\.googleusercontent\\.com")) ||
            !nonce.matches(Regex("[A-Za-z0-9_-]{43}"))) {
            call.reject("Invalid Google sign-in request.")
            return
        }
        scope.launch {
            if (active) { call.reject("Sign-in is already open."); return@launch }
            active = true
            try {
                val activity = activity
                val option = GetSignInWithGoogleOption.Builder(clientId).setNonce(nonce).build()
                val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
                val credential = CredentialManager.create(activity).getCredential(activity, request).credential
                if (credential !is CustomCredential || credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL)
                    throw IllegalStateException("Unexpected credential")
                val token = GoogleIdTokenCredential.createFrom(credential.data).idToken
                call.resolve(JSObject().put("idToken", token))
            } catch (e: GetCredentialCancellationException) {
                call.reject("Sign-in cancelled.")
            } catch (e: CancellationException) {
                call.reject("Sign-in interrupted.")
                throw e
            } catch (e: Exception) {
                call.reject("Google sign-in unavailable. Check your Google account and try again.")
            } finally { active = false }
        }
    }
    override fun handleOnDestroy() { scope.cancel(); super.handleOnDestroy() }
}
