package com.cypher.etclient

import android.os.Bundle
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(SecureVaultPlugin::class.java)
        registerPlugin(AppSecurityPlugin::class.java)
        registerPlugin(SurveyBridgePlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}
