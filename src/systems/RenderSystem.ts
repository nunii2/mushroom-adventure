import type { RenderState } from "../RenderState.ts";
import type { Scene } from "../Scene.ts";


/**
 * A system that renders the given scene.
 * @param state render state
 * @param scene the scene
 */ 
export function render(state: RenderState, scene: Scene) {
    const canvasTexture = state.context.getCurrentTexture();
    const depthView = state.sceneDepthTexture.view;

    const commandEncoder = state.device.createCommandEncoder();

    state.fireflyRenderer?.compute(commandEncoder);   

    const renderPass = commandEncoder.beginRenderPass({
        colorAttachments: [{
            // view: canvasTexture.createView(),
            // loadOp: 'clear',
            // storeOp: 'store',
            // clearValue: [0.71, 0.84, 0.76, 1.0]  
            view: state.temporalTexture.view,
            // resolveTarget: canvasTexture.createView(),
            resolveTarget: state.sceneTexture.view, 
            //clearValue: { r: 0.71, g: 0.84, b: 0.76, a: 1.0 }, // deixa el teu color de fons actual
            clearValue: { r: 0.008, g: 0.012, b: 0.035, a: 1.0 },
            loadOp: 'clear',
            storeOp: 'discard',
        }],
        depthStencilAttachment: {
            view: depthView,
            depthStoreOp: 'store',
            depthLoadOp: 'clear',
            depthClearValue: 1,
            depthReadOnly: false,
        }
    });

    state.unlitRenderer?.render(renderPass, scene);
    state.fireflyRenderer?.render(renderPass);   

    renderPass.end();
    state.PostProcessRenderer?.render(commandEncoder, canvasTexture.createView());
    state.device.queue.submit([commandEncoder.finish()]);
}