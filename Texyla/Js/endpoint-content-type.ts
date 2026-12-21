import contentType from '../config/endpoint-content-type.json';

/**
 * Content-Type for a request to the endpoint.
 */
export function getEndpointRequestContentType(): string {
  return contentType.request;
}

/**
 * Content-Type for a response from the endpoint.
 */
export function getEndpointResponseContentType(): string {
  return contentType.response;
}