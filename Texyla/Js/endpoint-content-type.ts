import contentType from '../config/endpoint-content-type.json';

/**
 * Content-Type pro požadavek na endpoint.
 */
export function getEndpointRequestContentType(): string {
  return contentType.request;
}

/**
 * Content-Type pro odpověď z endpointu.
 */
export function getEndpointResponseContentType(): string {
  return contentType.response;
}