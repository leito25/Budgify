package com.budgify.app;

import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Opens Android's print dialog for the page on screen, using its print styles. */
@CapacitorPlugin(name = "BudgifyPrint")
public class PrintPlugin extends Plugin {

    @PluginMethod
    public void print(PluginCall call) {
        getActivity()
            .runOnUiThread(() -> {
                try {
                    PrintManager manager = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                    PrintAttributes letter = new PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.NA_LETTER)
                        .build();
                    manager.print("Budgify", getBridge().getWebView().createPrintDocumentAdapter("Budgify"), letter);
                    call.resolve();
                } catch (Exception error) {
                    call.reject("The print dialog could not be opened.", error);
                }
            });
    }
}
