package com.lifeatlas.app;

import com.getcapacitor.annotation.CapacitorPlugin;

/** Separate cache, package and signer policy; never accepts arbitrary application IDs. */
@CapacitorPlugin(name = "AtlasFinanceApps")
public final class AtlasFinanceAppsPlugin extends AtlasAppsPlugin {
    @Override protected boolean finance() { return true; }
}
