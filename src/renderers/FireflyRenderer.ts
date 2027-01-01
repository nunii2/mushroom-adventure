import { Camera } from "../components/Camera.ts";
import type { Entity } from "../Entity.ts";
import type { RenderState } from "../RenderState.ts";
import shaderCode from "../shaders/Fireflies.wgsl?raw";

const COUNT = 150; //300
const AREA_RADIUS = 35;     
const FLOATS = 12;  //12         

export class FireflyRenderer {
    private device: GPUDevice;
    private computePipeline: GPUComputePipeline;
    private renderPipeline: GPURenderPipeline;
    private computeBindGroup: GPUBindGroup;
    private renderBindGroup: GPUBindGroup;
    private paramsBuffer: GPUBuffer;
    private params = new Float32Array(8);
    private time = 0;

    constructor(state: RenderState, camera: Entity) {
        const device = state.device;
        this.device = device;

        const data = new Float32Array(COUNT * FLOATS);
        for (let i = 0; i < COUNT; i++) {
            const angle = Math.random() * Math.PI * 2;
            const radius = Math.sqrt(Math.random()) * AREA_RADIUS;
            const x = Math.cos(angle) * radius;
            const y = 0.4 + Math.random() * 2.0;
            const z = Math.sin(angle) * radius;

            data.set([x, y, z, Math.random() * 100, 0, 0, 0, 0.08 + Math.random() * 0.06, x, y, z, 1.5 + Math.random() * 2.5,], i * FLOATS);
        }

        const particleBuffer = device.createBuffer({
            label: "FireflyBuffer",
            size: data.byteLength,
            usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(particleBuffer, 0, data);

        this.paramsBuffer = device.createBuffer({
            label: "FireflyParams",
            size: this.params.byteLength,
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });

        const module = device.createShaderModule({ label: "FireflyShader", code: shaderCode });

        this.computePipeline = device.createComputePipeline({
            label: "FireflyComputePipeline",
            layout: "auto",
            compute: { module, entryPoint: "simulate" },
        });

        this.renderPipeline = device.createRenderPipeline({
            label: "FireflyRenderPipeline",
            layout: "auto",
            vertex: { module, entryPoint: "vertexMain" },
            fragment: {
                module,
                entryPoint: "fragmentMain",
                targets: [{
                    format: state.sceneFormat,
                    blend: {    
                        color: { srcFactor: "one", dstFactor: "one" },
                        alpha: { srcFactor: "zero", dstFactor: "one" },
                    },
                }],
            },
            depthStencil: {
                format: state.sceneDepthTexture.texture.format,
                depthWriteEnabled: false,   // hidden by trees, but not by each other
                depthCompare: "less",
            },
            multisample: { count: state.sampleCount },
        });

        this.computeBindGroup = device.createBindGroup({
            layout: this.computePipeline.getBindGroupLayout(0),
            entries: [
                { binding: 0, resource: { buffer: particleBuffer } },
                { binding: 2, resource: { buffer: this.paramsBuffer } },
            ],
        });

        this.renderBindGroup = device.createBindGroup({
            layout: this.renderPipeline.getBindGroupLayout(0),
            entries: [
                { binding: 1, resource: { buffer: particleBuffer } },
                { binding: 2, resource: { buffer: this.paramsBuffer } },
                { binding: 3, resource: { buffer: camera.getComponent(Camera)!.cameraBuffer! } },
            ],
        });
    }

    
    update(dt: number, player: ArrayLike<number>) {
        const step = Math.min(Math.max(dt, 0), 0.05);
        this.time += step;
        this.params.set([player[0], player[1], player[2], step, this.time]);
        this.device.queue.writeBuffer(this.paramsBuffer, 0, this.params);
    }

    compute(encoder: GPUCommandEncoder) {
        const pass = encoder.beginComputePass({ label: "FireflyComputePass" });
        pass.setPipeline(this.computePipeline);
        pass.setBindGroup(0, this.computeBindGroup);
        pass.dispatchWorkgroups(Math.ceil(COUNT / 64));
        pass.end();
    }

    render(pass: GPURenderPassEncoder) {
        pass.setPipeline(this.renderPipeline);
        pass.setBindGroup(0, this.renderBindGroup);
        pass.draw(6, COUNT);
    }
}
