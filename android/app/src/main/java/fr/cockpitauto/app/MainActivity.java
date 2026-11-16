package fr.cockpitauto.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Modules propres à l'application (hors npm) : à déclarer avant le démarrage du pont.
        registerPlugin(PartageRecu.class);
        super.onCreate(savedInstanceState);
    }
}
