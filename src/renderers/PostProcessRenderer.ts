import type { RenderState } from "../RenderState.ts";
import shaderCode from "../shaders/PostProcess.wgsl?raw";

/**
 * A post-processing renderer that reads the HDR scene texture,
 * applies Tone Mapping (Reinhard) and Gamma Correction, and draws to the screen.
 */
export class PostProcessRenderer {
    pipeline: GPURenderPipeline;
    bindGroupLayout: GPUBindGroupLayout;
    bindGroup: GPUBindGroup;
    linearSampler: GPUSampler;

    constructor(renderState: RenderState) {
        const device = renderState.device;

        // 1. Define the layout matching @group(0) in BasicPostProcess.wgsl
        this.bindGroupLayout = device.createBindGroupLayout({
            label: 'BasicPostProcessLayout',
            entries: [
                {
                    binding: 0, // baseTexture
                    visibility: GPUShaderStage.FRAGMENT,
                    texture: {
                        sampleType: 'float',
                        viewDimension: '2d',
                        multisampled: false
                    }
                },
                {
                    binding: 1, // textureSampler
                    visibility: GPUShaderStage.FRAGMENT,
                    sampler: {
                        type: 'filtering'
                    }
                },
                {
                    binding: 2, // depthTexture
                    visibility: GPUShaderStage.FRAGMENT,
                    texture: {
                        sampleType: 'depth',
                        viewDimension: '2d',
                        multisampled: true
                    }
                }
            ]
        });

        const pipelineLayout = device.createPipelineLayout({
            label: 'BasicPostProcessPipelineLayout',
            bindGroupLayouts: [this.bindGroupLayout]
        });

        const shaderModule = device.createShaderModule({
            label: 'BasicPostProcessShader',
            code: shaderCode
        });

        // 2. Create the render pipeline targeting the canvas format
        this.pipeline = device.createRenderPipeline({
            label: 'BasicPostProcessPipeline',
            layout: pipelineLayout,
            vertex: {
                module: shaderModule,
                entryPoint: 'vertexMain'
            },
            fragment: {
                module: shaderModule,
                entryPoint: 'fragmentMain',
                targets: [{ format: renderState.canvasFormat }]
            },
            primitive: {
                topology: 'triangle-list'
            }
        });

        // 3. Linear sampler for smooth texture sampling
        this.linearSampler = device.createSampler({
            label: 'PostProcessLinearSampler',
            magFilter: 'linear',
            minFilter: 'linear'
        });

        // 4. Create the initial bind group pointing to sceneTexture
        this.bindGroup = this.createBindGroup(renderState);
    }

    private createBindGroup(renderState: RenderState): GPUBindGroup {
        return renderState.device.createBindGroup({
            label: 'BasicPostProcessBindGroup',
            layout: this.bindGroupLayout,
            entries: [
                {
                    binding: 0,
                    resource: renderState.sceneTexture.view
                },
                {
                    binding: 1,
                    resource: this.linearSampler
                },
                {
                binding: 2,
                resource: renderState.sceneDepthTexture.view
                }
            ]
        });
    }

    /**
     * Recreates the bind group when the window is resized and sceneTexture is recreated.
     */
    updateBindGroup(renderState: RenderState) {
        this.bindGroup = this.createBindGroup(renderState);
    }

    /**
     * Executes the post-processing pass, drawing a fullscreen triangle to the target view.
     */
    render(commandEncoder: GPUCommandEncoder, targetView: GPUTextureView) {
        const pass = commandEncoder.beginRenderPass({
            label: 'BasicPostProcessPass',
            colorAttachments: [{
                view: targetView,
                loadOp: 'clear',
                storeOp: 'store',
                clearValue: { r: 0.0, g: 0.0, b: 0.0, a: 1.0 }
            }]
        });

        pass.setPipeline(this.pipeline);
        pass.setBindGroup(0, this.bindGroup);
        pass.draw(3); // Draws the single fullscreen triangle (3 vertices)
        pass.end();
    }
}